import { randomUUID } from 'node:crypto';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import * as request from 'supertest';
import type { App } from 'supertest/types';
import { AppModule } from 'src/app.module';
import { globalValidationPipeOptions } from 'src/config/validation';
import { OutboxEventStatus, OutboxEventType } from 'src/generated/prisma/enums';
import { resend } from 'src/infrastructure/mail/resend.service';
import { EmailOutboxProcessor } from 'src/infrastructure/outbox/email-outbox.processor';
import { PrismaService } from 'src/infrastructure/prisma/prisma.service';

describe('Email verification confirmation (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let processor: EmailOutboxProcessor;
  let email: string;
  let send: jest.SpiedFunction<typeof resend.emails.send>;

  const acceptedEmail = {
    data: { id: 'test-email-id' },
    error: null,
    headers: null,
  };

  beforeAll(async () => {
    if (!process.env.TEST_DATABASE_URL) {
      throw new Error(
        'Set TEST_DATABASE_URL to a disposable, migrated PostgreSQL database.',
      );
    }

    const module = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = module.createNestApplication({ logger: false });
    app.useGlobalPipes(new ValidationPipe(globalValidationPipeOptions));
    await app.init();
    prisma = app.get(PrismaService);
    processor = app.get(EmailOutboxProcessor);
  });

  beforeEach(() => {
    email = `auth-confirmation-${randomUUID()}@example.test`;
    send = jest.spyOn(resend.emails, 'send').mockResolvedValue(acceptedEmail);
  });

  afterEach(async () => {
    send?.mockRestore();
    if (prisma && email) {
      await prisma.$transaction([
        prisma.outboxEvent.deleteMany({
          where: { payload: { path: ['to'], equals: email } },
        }),
        prisma.session.deleteMany({ where: { user: { email } } }),
        prisma.user.deleteMany({ where: { email } }),
      ]);
    }
  });

  afterAll(async () => {
    await app?.close();
  });

  async function eventsForCustomer() {
    return prisma.outboxEvent.findMany({
      where: { payload: { path: ['to'], equals: email } },
      orderBy: { createdAt: 'asc' },
    });
  }

  async function registerCustomer() {
    await request(app.getHttpServer())
      .post('/auth/register')
      .send({ name: 'Verification Test', email, password: 'Verification1!' })
      .expect(201);

    const events = await eventsForCustomer();
    expect(events.map(({ type }) => type)).toEqual([
      OutboxEventType.AUTH_VERIFICATION_EMAIL,
    ]);

    const { payload } = events[0];
    if (
      !payload ||
      typeof payload !== 'object' ||
      Array.isArray(payload) ||
      typeof payload.link !== 'string'
    ) {
      throw new Error('Registration did not queue a verification link.');
    }

    const token = new URL(payload.link).searchParams.get('token');
    if (!token) {
      throw new Error('The queued verification link did not contain a token.');
    }
    return token;
  }

  function verifyEmail(token: string) {
    return request(app.getHttpServer())
      .post('/auth/verify-email')
      .send({ token });
  }

  it('queues one confirmation for concurrent verification and subsequent link reuse', async () => {
    const token = await registerCustomer();

    await Promise.all([
      verifyEmail(token).expect(200),
      verifyEmail(token).expect(200),
    ]);
    await verifyEmail(token).expect(200);

    const customer = await prisma.user.findUniqueOrThrow({ where: { email } });
    expect(customer.isEmailVerified).toBe(true);
    const events = await eventsForCustomer();
    expect(events.map(({ type }) => type)).toEqual([
      OutboxEventType.AUTH_VERIFICATION_EMAIL,
      OutboxEventType.AUTH_EMAIL_VERIFIED_CONFIRMATION,
    ]);
    expect(events[1].payload).toEqual({ to: email });
  });

  it('keeps the customer unverified and queues no confirmation for invalid or expired links', async () => {
    await registerCustomer();
    const jwt = new JwtService({ secret: process.env.JWT_SECRET });
    const expiredToken = jwt.sign(
      { email, tokenType: 'emailVerification' },
      { expiresIn: -60 },
    );

    await verifyEmail('invalid-token').expect(401);
    await verifyEmail(expiredToken).expect(401);

    const customer = await prisma.user.findUniqueOrThrow({ where: { email } });
    expect(customer.isEmailVerified).toBe(false);
    expect((await eventsForCustomer()).map(({ type }) => type)).toEqual([
      OutboxEventType.AUTH_VERIFICATION_EMAIL,
    ]);
  });

  it('rolls back verification when the outbox insert fails and succeeds when retried', async () => {
    const token = await registerCustomer();

    await prisma.$executeRaw`
      ALTER TABLE "OutboxEvent" ADD CONSTRAINT "test_reject_verification_confirmation"
      CHECK ("type" <> 'AUTH_EMAIL_VERIFIED_CONFIRMATION') NOT VALID
    `;
    try {
      await verifyEmail(token).expect(500);
      const customer = await prisma.user.findUniqueOrThrow({
        where: { email },
      });
      expect(customer.isEmailVerified).toBe(false);
      expect(
        await prisma.session.count({ where: { userId: customer.id } }),
      ).toBe(0);
      expect((await eventsForCustomer()).map(({ type }) => type)).toEqual([
        OutboxEventType.AUTH_VERIFICATION_EMAIL,
      ]);
    } finally {
      await prisma.$executeRaw`
        ALTER TABLE "OutboxEvent" DROP CONSTRAINT "test_reject_verification_confirmation"
      `;
    }

    await verifyEmail(token).expect(200);
    expect((await eventsForCustomer()).map(({ type }) => type)).toEqual([
      OutboxEventType.AUTH_VERIFICATION_EMAIL,
      OutboxEventType.AUTH_EMAIL_VERIFIED_CONFIRMATION,
    ]);
  });

  it('retries a failed confirmation with the same Resend idempotency key', async () => {
    const token = await registerCustomer();
    await processor.processDueEvents();
    send.mockClear();
    await verifyEmail(token).expect(200);

    send.mockResolvedValueOnce({
      data: null,
      error: {
        message: 'Resend unavailable',
        name: 'application_error',
        statusCode: 503,
      },
      headers: null,
    });

    await expect(processor.processDueEvents()).resolves.toBe(0);
    const confirmation = (await eventsForCustomer()).find(
      ({ type }) => type === OutboxEventType.AUTH_EMAIL_VERIFIED_CONFIRMATION,
    );
    expect(confirmation).toMatchObject({
      attempts: 1,
      lastError: 'Resend unavailable',
      status: OutboxEventStatus.FAILED,
    });
    if (!confirmation) {
      throw new Error('Verification did not queue a confirmation email.');
    }

    await expect(
      processor.processDueEvents(confirmation.availableAt),
    ).resolves.toBe(1);
    expect(send).toHaveBeenCalledTimes(2);
    expect(send.mock.calls[0]).toEqual(send.mock.calls[1]);
    expect(send.mock.calls[0][0]).toMatchObject({
      to: email,
      subject: 'Your Email Is Verified',
    });
    expect(send.mock.calls[0][1]).toEqual({ idempotencyKey: confirmation.id });
    const delivered = await prisma.outboxEvent.findUniqueOrThrow({
      where: { id: confirmation.id },
    });
    expect(delivered.status).toBe(OutboxEventStatus.PROCESSED);
  });
});

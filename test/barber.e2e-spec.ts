import { randomUUID } from 'node:crypto';
import {
  ForbiddenException,
  INestApplication,
  ValidationPipe,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as request from 'supertest';
import type { App } from 'supertest/types';
import { AppModule } from 'src/app.module';
import { Role } from 'src/common/constants/role.enum';
import { globalValidationPipeOptions } from 'src/config/validation';
import { PrismaService } from 'src/infrastructure/prisma/prisma.service';
import { TokenService } from 'src/modules/auth/infrastructure/services/jwt.service';

describe('Barber profiles (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let tokenService: TokenService;
  const fixture = randomUUID();
  const createdAt = new Date('2026-12-01T09:00:00.000Z');
  const deactivatedAt = new Date('2026-12-02T09:00:00.000Z');

  function createUser(name: string, role: Role) {
    return {
      id: `${fixture}-${name}`,
      name,
      email: `${name}.${fixture}@example.test`,
      role,
      isEmailVerified: true,
    };
  }

  const barber = createUser('barber', Role.Barber);
  const otherBarber = createUser('other-barber', Role.Barber);
  const inactiveBarber = createUser('inactive-barber', Role.Barber);
  const newBarber = createUser('new-barber', Role.Barber);
  const defaultBarber = createUser('default-barber', Role.Barber);
  const nullEmailBarber = createUser('null-email-barber', Role.Barber);
  const deletedBarber = {
    ...createUser('deleted-barber', Role.Barber),
    deletedAt: new Date(),
  };
  const customer = createUser('customer', Role.Customer);
  const admin = createUser('admin', Role.Admin);
  const unlistedAdmin = createUser('unlisted-admin', Role.Admin);
  const users = [
    barber,
    otherBarber,
    inactiveBarber,
    newBarber,
    defaultBarber,
    nullEmailBarber,
    deletedBarber,
    customer,
    admin,
    unlistedAdmin,
  ];
  const publicProfile = {
    id: `public-${fixture}`,
    displayName: `Public barber ${fixture}`,
    phone: `+4479001-${fixture}`,
    publicEmail: `bookings.${fixture}@example.test`,
  };
  const legacyProfile = {
    id: `legacy-${fixture}`,
    displayName: `Legacy barber ${fixture}`,
    phone: `+4479002-${fixture}`,
    publicEmail: otherBarber.email,
  };
  const inactiveId = `inactive-${fixture}`;
  const detailPath = `/barbers/${publicProfile.id}`;

  async function bearer(user: ReturnType<typeof createUser>) {
    const token = await tokenService.signToken({
      sub: user.id,
      email: user.email,
      role: user.role,
      tokenType: 'access',
    });
    return `Bearer ${token}`;
  }

  beforeAll(async () => {
    if (!process.env.TEST_DATABASE_URL) {
      throw new Error(
        'Set TEST_DATABASE_URL to a disposable, migrated PostgreSQL database.',
      );
    }
    jest.replaceProperty(process, 'env', {
      ...process.env,
      ADMIN_EMAIL_ALLOWLIST: admin.email,
    });
    const module = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = module.createNestApplication({ logger: false });
    app.useGlobalPipes(new ValidationPipe(globalValidationPipeOptions));
    await app.init();
    prisma = app.get(PrismaService);
    tokenService = app.get(TokenService);
    await prisma.user.createMany({ data: users });
    await prisma.barber.createMany({
      data: [
        { ...publicProfile, userId: barber.id, createdAt },
        { ...legacyProfile, userId: otherBarber.id, createdAt },
        {
          id: inactiveId,
          userId: inactiveBarber.id,
          displayName: `Inactive barber ${fixture}`,
          phone: `+4479003-${fixture}`,
          publicEmail: inactiveBarber.email,
          isActive: false,
          createdAt,
          deactivatedAt,
        },
      ],
    });
  });

  afterAll(async () => {
    try {
      await prisma?.user.deleteMany({
        where: { id: { in: users.map(({ id }) => id) } },
      });
    } finally {
      await app?.close();
      jest.restoreAllMocks();
    }
  });

  it('shows guests only the public fields of active barbers', async () => {
    const response = await request(app.getHttpServer())
      .get('/barbers')
      .expect(200);
    const profiles = response.body as Array<{ id: string }>;

    expect(profiles.find(({ id }) => id === publicProfile.id)).toEqual(
      publicProfile,
    );
    expect(profiles.find(({ id }) => id === legacyProfile.id)).toEqual(
      legacyProfile,
    );
    expect(profiles.find(({ id }) => id === inactiveId)).toBeUndefined();
  });

  it('requires authentication for private detail', async () => {
    await request(app.getHttpServer()).get(detailPath).expect(401);
  });

  it('keeps private detail unavailable to signed-in customers', async () => {
    await request(app.getHttpServer())
      .get(detailPath)
      .set('Authorization', await bearer(customer))
      .expect(403);
  });

  it('allows barbers to read their own private profile', async () => {
    const response = await request(app.getHttpServer())
      .get(detailPath)
      .set('Authorization', await bearer(barber))
      .expect(200);

    expect(response.body).toEqual({
      ...publicProfile,
      userId: barber.id,
      isActive: true,
      createdAt: createdAt.toISOString(),
      deactivatedAt: null,
    });
  });

  it('denies another barber private detail', async () => {
    await request(app.getHttpServer())
      .get(detailPath)
      .set('Authorization', await bearer(otherBarber))
      .expect(404);
  });

  it('lets admins read every property of any barber profile', async () => {
    const { accessToken } = await tokenService.issueTokens(admin);
    const header = `Bearer ${accessToken}`;
    const response = await request(app.getHttpServer())
      .get(`/barbers/${inactiveId}`)
      .set('Authorization', header)
      .expect(200);

    expect(response.body).toEqual({
      id: inactiveId,
      userId: inactiveBarber.id,
      displayName: `Inactive barber ${fixture}`,
      isActive: false,
      phone: `+4479003-${fixture}`,
      publicEmail: inactiveBarber.email,
      createdAt: createdAt.toISOString(),
      deactivatedAt: deactivatedAt.toISOString(),
    });

    await request(app.getHttpServer())
      .get(`/barbers/missing-${fixture}`)
      .set('Authorization', header)
      .expect(404);

    const list = await request(app.getHttpServer())
      .get('/barbers/admin')
      .set('Authorization', header)
      .expect(200);
    expect(list.body).toContainEqual(response.body);
    expect(list.body).toContainEqual(
      expect.objectContaining({
        ...publicProfile,
        userId: barber.id,
      }),
    );
  });

  it('denies admin sign-in and private reads for an email outside the allowlist', async () => {
    await expect(tokenService.issueTokens(unlistedAdmin)).rejects.toThrow(
      ForbiddenException,
    );
    await request(app.getHttpServer())
      .get('/barbers/admin')
      .set('Authorization', await bearer(unlistedAdmin))
      .expect(403);
  });

  it('requires an admin for the private barber list', async () => {
    await request(app.getHttpServer()).get('/barbers/admin').expect(401);
    await request(app.getHttpServer())
      .get('/barbers/admin')
      .set('Authorization', await bearer(barber))
      .expect(403);
  });

  it.each([
    ['post', '/barbers'],
    ['put', detailPath],
    ['delete', detailPath],
  ] as const)('requires an admin for %s %s', async (method, path) => {
    await request(app.getHttpServer())[method](path).expect(401);
    await request(app.getHttpServer())
      [method](path)
      .set('Authorization', await bearer(barber))
      .expect(403);
  });

  it('stores and validates the designated public contact email on admin writes', async () => {
    const header = await bearer(admin);
    const email = `new-bookings.${fixture}@example.test`;

    await request(app.getHttpServer())
      .post('/barbers')
      .set('Authorization', header)
      .send({
        barberId: newBarber.id,
        name: `New barber ${fixture}`,
        phone: `+4479004-${fixture}`,
        email,
      })
      .expect(201);

    const created = await prisma.barber.findUniqueOrThrow({
      where: { userId: newBarber.id },
    });
    expect(created.publicEmail).toBe(email);
    const path = `/barbers/${created.id}`;

    await request(app.getHttpServer())
      .put(path)
      .set('Authorization', header)
      .send({ publicEmail: 'invalid-email' })
      .expect(400);

    await request(app.getHttpServer())
      .put(path)
      .set('Authorization', header)
      .send({ publicEmail: null })
      .expect(400);

    await request(app.getHttpServer())
      .put(path)
      .set('Authorization', header)
      .send({ phone: created.phone })
      .expect(200);

    const updated = await prisma.barber.findUniqueOrThrow({
      where: { id: created.id },
    });
    expect(updated.publicEmail).toBe(email);

    const replacement = `updated-bookings.${fixture}@example.test`;
    await request(app.getHttpServer())
      .put(path)
      .set('Authorization', header)
      .send({ publicEmail: replacement })
      .expect(200);
    expect(
      await prisma.barber.findUniqueOrThrow({ where: { id: created.id } }),
    ).toEqual(expect.objectContaining({ publicEmail: replacement }));
  });

  it.each([
    ['omitted', defaultBarber, undefined],
    ['null', nullEmailBarber, null],
  ] as const)(
    'persists the sign-up email when the public email is %s',
    async (_label, user, email) => {
      await request(app.getHttpServer())
        .post('/barbers')
        .set('Authorization', await bearer(admin))
        .send({
          barberId: user.id,
          name: user.id,
          phone: `phone-${user.id}`,
          email,
        })
        .expect(201);

      const created = await prisma.barber.findUniqueOrThrow({
        where: { userId: user.id },
      });
      expect(created.publicEmail).toBe(user.email);

      // The published address is a snapshot, not a live account-email fallback.
      await prisma.user.update({
        where: { id: user.id },
        data: { email: `changed.${user.email}` },
      });
      const response = await request(app.getHttpServer())
        .get('/barbers')
        .expect(200);
      expect(response.body).toContainEqual({
        id: created.id,
        displayName: created.displayName,
        phone: created.phone,
        publicEmail: user.email,
      });
    },
  );

  it.each(['invalid-email', '', '   '])(
    'rejects an explicitly invalid creation email %j without using the default',
    async (email) => {
      await request(app.getHttpServer())
        .post('/barbers')
        .set('Authorization', await bearer(admin))
        .send({
          barberId: newBarber.id,
          name: 'Invalid',
          phone: 'invalid',
          email,
        })
        .expect(400);
    },
  );

  it.each([`missing-${fixture}`, deletedBarber.id])(
    'does not resolve a fallback from missing or deleted account %s',
    async (barberId) => {
      await request(app.getHttpServer())
        .post('/barbers')
        .set('Authorization', await bearer(admin))
        .send({ barberId, name: barberId, phone: barberId })
        .expect(404);
      expect(
        await prisma.barber.findUnique({ where: { userId: barberId } }),
      ).toBeNull();
    },
  );
});

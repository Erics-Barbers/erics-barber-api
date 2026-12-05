import { EmailOutboxProcessor } from './email-outbox.processor';
import { OutboxEventStatus, OutboxEventType } from 'src/generated/prisma/enums';

describe('EmailOutboxProcessor', () => {
  const originalOutboxEnabled = process.env.EMAIL_OUTBOX_PROCESSOR_ENABLED;

  const resendService = {
    sendEmail: jest.fn(),
  };
  const acceptedEmail = { data: { id: 'resend-email-id' }, error: null };

  const createPrismaService = () => ({
    outboxEvent: {
      findMany: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
    },
  });

  beforeEach(() => {
    jest.clearAllMocks();
    delete process.env.EMAIL_OUTBOX_PROCESSOR_ENABLED;
  });

  afterAll(() => {
    if (originalOutboxEnabled === undefined) {
      delete process.env.EMAIL_OUTBOX_PROCESSOR_ENABLED;
    } else {
      process.env.EMAIL_OUTBOX_PROCESSOR_ENABLED = originalOutboxEnabled;
    }
  });

  it('skips scheduled processing when disabled by environment', async () => {
    process.env.EMAIL_OUTBOX_PROCESSOR_ENABLED = 'false';
    const processor = new EmailOutboxProcessor(
      createPrismaService() as never,
      resendService as never,
    );
    const processDueEvents = jest.spyOn(processor, 'processDueEvents');

    await processor.handleOutbox();

    expect(processDueEvents).not.toHaveBeenCalled();
  });

  it('sends due booking email events and marks them processed', async () => {
    const prismaService = createPrismaService();
    const event = {
      id: 'event-id',
      attempts: 0,
      createdAt: new Date('2026-08-01T09:00:00.000Z'),
      payload: {
        appointmentDate: '2026-08-01T10:00:00.000Z',
        barberName: 'Eric',
        bookingReference: 'booking-id',
        pricePence: 2500,
        serviceName: 'Haircut',
        status: 'CONFIRMED',
        to: 'customer@example.com',
      },
      status: OutboxEventStatus.PENDING,
      type: OutboxEventType.BOOKING_CONFIRMATION_EMAIL,
      updatedAt: new Date('2026-08-01T09:00:00.000Z'),
    };
    prismaService.outboxEvent.findMany.mockResolvedValue([event]);
    prismaService.outboxEvent.updateMany.mockResolvedValue({ count: 1 });
    prismaService.outboxEvent.update.mockResolvedValue({});
    resendService.sendEmail.mockResolvedValue(acceptedEmail);

    const processor = new EmailOutboxProcessor(
      prismaService as never,
      resendService as never,
    );

    const processedCount = await processor.processDueEvents(
      new Date('2026-08-01T09:30:00.000Z'),
    );

    expect(resendService.sendEmail).toHaveBeenCalledWith(
      'customer@example.com',
      'Booking Confirmation',
      expect.stringContaining('Booking confirmed'),
      event.id,
    );
    expect(prismaService.outboxEvent.update).toHaveBeenCalledWith({
      where: { id: 'event-id' },
      data: {
        lastError: null,
        processedAt: expect.any(Date) as Date,
        status: OutboxEventStatus.PROCESSED,
      },
    });
    expect(processedCount).toBe(1);
  });

  it.each([
    {
      title: 'updated',
      type: OutboxEventType.BOOKING_UPDATED_EMAIL,
      subject: 'Booking Updated',
      renderedTitle: 'Booking updated',
      status: 'CONFIRMED',
    },
    {
      title: 'cancelled',
      type: OutboxEventType.BOOKING_CANCELLED_EMAIL,
      subject: 'Booking Cancelled',
      renderedTitle: 'Booking cancelled',
      status: 'CANCELLED',
    },
  ])(
    'sends due booking $title email events with booking details',
    async ({ type, subject, renderedTitle, status }) => {
      const prismaService = createPrismaService();
      const event = {
        id: 'event-id',
        attempts: 0,
        createdAt: new Date('2026-08-01T09:00:00.000Z'),
        payload: {
          appointmentDate: '2026-08-01T10:00:00.000Z',
          barberName: 'Eric',
          bookingReference: 'booking-id',
          pricePence: 3500,
          serviceName: 'Haircut + Beard',
          status,
          to: 'customer@example.com',
        },
        status: OutboxEventStatus.PENDING,
        type,
        updatedAt: new Date('2026-08-01T09:00:00.000Z'),
      };
      prismaService.outboxEvent.findMany.mockResolvedValue([event]);
      prismaService.outboxEvent.updateMany.mockResolvedValue({ count: 1 });
      prismaService.outboxEvent.update.mockResolvedValue({});
      resendService.sendEmail.mockResolvedValue(acceptedEmail);

      const processor = new EmailOutboxProcessor(
        prismaService as never,
        resendService as never,
      );

      const processedCount = await processor.processDueEvents(
        new Date('2026-08-01T09:30:00.000Z'),
      );

      expect(resendService.sendEmail).toHaveBeenCalledWith(
        'customer@example.com',
        subject,
        expect.stringContaining(renderedTitle),
        event.id,
      );
      expect(resendService.sendEmail).toHaveBeenCalledWith(
        'customer@example.com',
        subject,
        expect.stringContaining('35.00'),
        event.id,
      );
      expect(resendService.sendEmail).toHaveBeenCalledWith(
        'customer@example.com',
        subject,
        expect.stringContaining('booking-id'),
        event.id,
      );
      expect(processedCount).toBe(1);
    },
  );

  it('sends due auth email events', async () => {
    const prismaService = createPrismaService();
    const event = {
      id: 'event-id',
      attempts: 0,
      createdAt: new Date('2026-08-01T09:00:00.000Z'),
      payload: {
        link: 'https://ui.example.test/email-verify?token=verification-token',
        to: 'customer@example.com',
      },
      status: OutboxEventStatus.PENDING,
      type: OutboxEventType.AUTH_VERIFICATION_EMAIL,
      updatedAt: new Date('2026-08-01T09:00:00.000Z'),
    };
    prismaService.outboxEvent.findMany.mockResolvedValue([event]);
    prismaService.outboxEvent.updateMany.mockResolvedValue({ count: 1 });
    prismaService.outboxEvent.update.mockResolvedValue({});
    resendService.sendEmail.mockResolvedValue(acceptedEmail);

    const processor = new EmailOutboxProcessor(
      prismaService as never,
      resendService as never,
    );

    const processedCount = await processor.processDueEvents(
      new Date('2026-08-01T09:30:00.000Z'),
    );

    expect(resendService.sendEmail).toHaveBeenCalledWith(
      'customer@example.com',
      'Verify Your Email',
      expect.stringContaining(
        'https://ui.example.test/email-verify?token=verification-token',
      ),
      event.id,
    );
    expect(processedCount).toBe(1);
  });

  it('retries a returned Resend error with the same confirmation send key', async () => {
    const prismaService = createPrismaService();
    const event = {
      id: 'verification-confirmation-id',
      attempts: 0,
      payload: { to: 'customer@example.com' },
      status: OutboxEventStatus.PENDING,
      type: OutboxEventType.AUTH_EMAIL_VERIFIED_CONFIRMATION,
      updatedAt: new Date('2026-08-01T09:00:00.000Z'),
    };
    const firstAttempt = new Date('2026-08-01T09:30:00.000Z');
    const secondAttempt = new Date('2026-08-01T09:32:00.000Z');
    prismaService.outboxEvent.findMany
      .mockResolvedValueOnce([event])
      .mockResolvedValueOnce([
        {
          ...event,
          attempts: 1,
          status: OutboxEventStatus.FAILED,
          updatedAt: firstAttempt,
        },
      ]);
    prismaService.outboxEvent.updateMany.mockResolvedValue({ count: 1 });
    prismaService.outboxEvent.update.mockResolvedValue({});
    resendService.sendEmail
      .mockResolvedValueOnce({ data: null, error: { message: 'Resend busy' } })
      .mockResolvedValueOnce(acceptedEmail);

    const processor = new EmailOutboxProcessor(
      prismaService as never,
      resendService as never,
    );

    await expect(processor.processDueEvents(firstAttempt)).resolves.toBe(0);
    expect(prismaService.outboxEvent.update).toHaveBeenNthCalledWith(1, {
      where: { id: event.id },
      data: {
        attempts: { increment: 1 },
        availableAt: secondAttempt,
        lastError: 'Resend busy',
        status: OutboxEventStatus.FAILED,
      },
    });

    await expect(processor.processDueEvents(secondAttempt)).resolves.toBe(1);
    expect(resendService.sendEmail).toHaveBeenCalledTimes(2);
    expect(resendService.sendEmail).toHaveBeenCalledWith(
      'customer@example.com',
      'Your Email Is Verified',
      expect.stringContaining('Your email is verified'),
      event.id,
    );
    expect(resendService.sendEmail.mock.calls[0]).toEqual(
      resendService.sendEmail.mock.calls[1],
    );
    expect(prismaService.outboxEvent.update).toHaveBeenNthCalledWith(2, {
      where: { id: event.id },
      data: {
        lastError: null,
        processedAt: expect.any(Date) as Date,
        status: OutboxEventStatus.PROCESSED,
      },
    });
  });

  it('skips a stale confirmation when another worker has already reclaimed it', async () => {
    const prismaService = createPrismaService();
    const event = {
      id: 'verification-confirmation-id',
      attempts: 0,
      payload: { to: 'customer@example.com' },
      status: OutboxEventStatus.PROCESSING,
      type: OutboxEventType.AUTH_EMAIL_VERIFIED_CONFIRMATION,
      updatedAt: new Date('2026-08-01T09:00:00.000Z'),
    };
    prismaService.outboxEvent.findMany.mockResolvedValue([event]);
    prismaService.outboxEvent.updateMany.mockResolvedValue({ count: 0 });
    const processor = new EmailOutboxProcessor(
      prismaService as never,
      resendService as never,
    );

    await expect(
      processor.processDueEvents(new Date('2026-08-01T09:30:00.000Z')),
    ).resolves.toBe(0);
    expect(prismaService.outboxEvent.updateMany).toHaveBeenCalledWith({
      where: {
        id: event.id,
        status: event.status,
        updatedAt: event.updatedAt,
      },
      data: { status: OutboxEventStatus.PROCESSING },
    });
    expect(resendService.sendEmail).not.toHaveBeenCalled();
    expect(prismaService.outboxEvent.update).not.toHaveBeenCalled();
  });

  it('marks failed email events for retry', async () => {
    const prismaService = createPrismaService();
    const event = {
      id: 'event-id',
      attempts: 1,
      createdAt: new Date('2026-08-01T09:00:00.000Z'),
      payload: {
        appointmentDate: '2026-08-01T10:00:00.000Z',
        bookingReference: 'booking-id',
        to: 'customer@example.com',
      },
      status: OutboxEventStatus.PENDING,
      type: OutboxEventType.BOOKING_UPDATED_EMAIL,
      updatedAt: new Date('2026-08-01T09:00:00.000Z'),
    };
    prismaService.outboxEvent.findMany.mockResolvedValue([event]);
    prismaService.outboxEvent.updateMany.mockResolvedValue({ count: 1 });
    prismaService.outboxEvent.update.mockResolvedValue({});
    resendService.sendEmail.mockRejectedValue(new Error('Resend unavailable'));

    const processor = new EmailOutboxProcessor(
      prismaService as never,
      resendService as never,
    );

    const processedCount = await processor.processDueEvents(
      new Date('2026-08-01T09:30:00.000Z'),
    );

    expect(prismaService.outboxEvent.update).toHaveBeenCalledWith({
      where: { id: 'event-id' },
      data: {
        attempts: { increment: 1 },
        availableAt: new Date('2026-08-01T09:34:00.000Z'),
        lastError: 'Resend unavailable',
        status: OutboxEventStatus.FAILED,
      },
    });
    expect(processedCount).toBe(0);
  });
});

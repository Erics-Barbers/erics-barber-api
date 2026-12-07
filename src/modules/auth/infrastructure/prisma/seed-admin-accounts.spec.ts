import { Role } from 'src/generated/prisma/enums';
import { seedAdminAccounts } from './seed-admin-accounts';

describe('admin account seeding', () => {
  const email = 'owner@example.test';
  const existing = {
    email,
    role: Role.ADMIN,
    isEmailVerified: true,
    deletedAt: null,
  };
  const prisma = {
    user: {
      findMany: jest.fn(),
      createMany: jest.fn(),
    },
  };

  beforeEach(() => jest.resetAllMocks());

  it('creates an allowlisted account without a default password and leaves it alone on rerun', async () => {
    prisma.user.findMany
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([existing]);
    prisma.user.createMany.mockResolvedValue({ count: 1 });

    await expect(seedAdminAccounts(prisma as never, [email])).resolves.toBe(1);
    await expect(seedAdminAccounts(prisma as never, [email])).resolves.toBe(0);

    expect(prisma.user.createMany).toHaveBeenCalledTimes(1);
    expect(prisma.user.createMany).toHaveBeenCalledWith({
      data: [
        {
          email,
          name: 'Administrator',
          role: Role.ADMIN,
          isEmailVerified: true,
        },
      ],
      skipDuplicates: true,
    });
  });

  it('does not promote an existing customer even if their email is allowlisted', async () => {
    prisma.user.findMany.mockResolvedValue([
      { ...existing, role: Role.CUSTOMER },
    ]);
    await expect(seedAdminAccounts(prisma as never, [email])).rejects.toThrow(
      'already in use',
    );
    expect(prisma.user.createMany).not.toHaveBeenCalled();
  });
});

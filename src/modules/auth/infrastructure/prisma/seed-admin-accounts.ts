import { getAdminEmails } from 'src/config/admin-access';
import type { Prisma } from 'src/generated/prisma/client';
import { Role } from 'src/generated/prisma/enums';

export async function seedAdminAccounts(
  prisma: Pick<Prisma.TransactionClient, 'user'>,
  emails = getAdminEmails(),
) {
  if (emails.length === 0) return 0;

  const existing = await prisma.user.findMany({
    where: { email: { in: emails, mode: 'insensitive' } },
    select: { email: true, role: true, isEmailVerified: true, deletedAt: true },
  });
  if (
    existing.some(
      (user) =>
        user.role !== Role.ADMIN || !user.isEmailVerified || user.deletedAt,
    )
  ) {
    throw new Error(
      'An allowlisted email is already in use by an account that cannot be seeded as an admin',
    );
  }

  const existingEmails = new Set(
    existing.map(({ email }) => email.toLowerCase()),
  );
  const missing = emails.filter((email) => !existingEmails.has(email));
  if (missing.length === 0) return 0;

  const { count } = await prisma.user.createMany({
    data: missing.map((email) => ({
      email,
      name: 'Administrator',
      role: Role.ADMIN,
      isEmailVerified: true,
    })),
    skipDuplicates: true,
  });
  if (count !== missing.length) {
    throw new Error(
      'An admin seed email changed concurrently. Run the seed again to verify the accounts.',
    );
  }
  return count;
}

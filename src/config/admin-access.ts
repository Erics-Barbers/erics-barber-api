import { ForbiddenException } from '@nestjs/common';
import { isEmail } from 'class-validator';
import { Role } from 'src/common/constants/role.enum';

export function getAdminEmails(
  value = process.env.ADMIN_EMAIL_ALLOWLIST ?? '',
) {
  const emails = new Set(
    value
      .split(',')
      .map((email) => email.trim().toLowerCase())
      .filter(Boolean),
  );
  if ([...emails].some((email) => !isEmail(email))) {
    throw new Error('ADMIN_EMAIL_ALLOWLIST contains an invalid email address');
  }
  return [...emails];
}

export function assertAllowedAdmin(user: {
  role?: string | null;
  email: string;
  isEmailVerified?: boolean;
}) {
  if (
    user.role !== Role.Admin ||
    !user.isEmailVerified ||
    !getAdminEmails().includes(user.email.trim().toLowerCase())
  ) {
    throw new ForbiddenException('Admin access is not permitted');
  }
}

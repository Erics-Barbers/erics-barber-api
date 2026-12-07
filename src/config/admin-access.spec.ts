import { ForbiddenException } from '@nestjs/common';
import { Role } from 'src/common/constants/role.enum';
import { assertAllowedAdmin, getAdminEmails } from './admin-access';

describe('admin email allowlist', () => {
  const admin = {
    role: Role.Admin,
    email: 'Owner@example.test',
    isEmailVerified: true,
  };

  afterEach(() => jest.restoreAllMocks());

  it('normalizes and deduplicates comma-separated emails', () => {
    expect(
      getAdminEmails(
        ' Owner@example.test, ,owner@example.test, second@example.test ',
      ),
    ).toEqual(['owner@example.test', 'second@example.test']);
  });

  it('rejects invalid configuration', () => {
    expect(() => getAdminEmails('owner@example.test, invalid')).toThrow(
      'invalid email address',
    );
  });

  it('requires an allowlisted verified admin account', () => {
    jest.replaceProperty(process, 'env', {
      ...process.env,
      ADMIN_EMAIL_ALLOWLIST: 'owner@example.test',
    });
    expect(() => assertAllowedAdmin(admin)).not.toThrow();
    expect(() => assertAllowedAdmin({ ...admin, role: Role.Customer })).toThrow(
      ForbiddenException,
    );
    expect(() =>
      assertAllowedAdmin({ ...admin, isEmailVerified: false }),
    ).toThrow(ForbiddenException);
    expect(() =>
      assertAllowedAdmin({ ...admin, email: 'other@example.test' }),
    ).toThrow(ForbiddenException);
    process.env.ADMIN_EMAIL_ALLOWLIST = '';
    expect(() => assertAllowedAdmin(admin)).toThrow(ForbiddenException);
  });
});

import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { seedAdminAccounts } from '../src/modules/auth/infrastructure/prisma/seed-admin-accounts';
import { PrismaClient } from '../src/generated/prisma/client';

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
});

prisma
  .$transaction((tx) => seedAdminAccounts(tx))
  .then((count) => console.log(`Created ${count} admin account(s).`))
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : 'Admin seed failed');
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());

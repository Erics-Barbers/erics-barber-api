# Eric's Barbers Auth and Booking API

## Description

Eric's Barbers API is the shared backend and business-rule enforcement boundary for the Next.js web client and React Native mobile client. It manages authentication, users, services, barbers, availability, and booking lifecycles. Transactional email is implemented; push notifications and payments remain future capabilities.

## Technologies Used

- [NestJS](https://nestjs.com/) - Progressive Node.js framework for building efficient and scalable server-side applications
- [Prisma ORM](https://www.prisma.io/) - Type-safe database ORM
- [TypeScript](https://www.typescriptlang.org/) - Strongly typed JavaScript
- [Jest](https://jestjs.io/) - Testing framework

## 3rd Party Integrations

- [Resend Email API Service](https://resend.com/) - Transactional email delivery
- [Google Calendar API Service](https://developers.google.com/calendar) - Calendar event management

## Getting Started

### Prerequisites

- Node.js 22.21.0 (see `package.json`)
- npm 10 or later
- PostgreSQL (or your preferred database)

### Installation

```bash
npm install
```

### Environment Setup

Create a `.env` file in the root directory and configure the following variables:

```
DATABASE_URL=postgresql://user:password@localhost:5432/erics_barber
RESEND_API_KEY=your_resend_api_key
HEALTH_CHECK_EMAIL_TO=ops@example.com
EMAIL_OUTBOX_PROCESSOR_ENABLED=true
AUTH_CLEANUP_JOBS_ENABLED=true
GOOGLE_CLIENT_ID=your_google_client_id
GOOGLE_CLIENT_SECRET=your_google_client_secret
```

## Browser automation data

The deployed test API can expose `POST /internal/automation/reset` for a
serialized CI run. The endpoint is excluded from OpenAPI and returns `404`
unless explicitly enabled.

Required Railway test-environment variables:

```env
AUTOMATION_RESET_ENABLED=true
AUTOMATION_RESET_EXPECTED_ENVIRONMENT_ID=<Railway test environment ID>
AUTOMATION_RESET_TOKEN=<at least 32 random characters>
```

The running Railway environment ID must match the expected ID and the
environment name must be `test`. Never configure these variables in
production. CI calls the endpoint with
`Authorization: Bearer <AUTOMATION_RESET_TOKEN>` before the full Playwright
suite. The reset uses a PostgreSQL advisory transaction lock, clears the
isolated test database, and installs versioned synthetic fixtures.

`EMAIL_OUTBOX_PROCESSOR_ENABLED` and `AUTH_CLEANUP_JOBS_ENABLED` default to enabled when unset. Set them to `false` only for isolated test or sleeping environments where scheduled background activity must be paused deliberately.

### Database Migration

```bash
npx prisma migrate deploy
```

### Running the Application

```bash
npm run start:dev
```

### Testing

```bash
npm run test
```

Run integration tests against a disposable PostgreSQL database. The verification suite exercises real database transactions and stubs Resend. Set `TEST_DATABASE_URL` to the disposable database and apply the current migrations before running the suite.

```bash
export TEST_DATABASE_URL=postgresql://user:password@localhost:5432/erics_barbers_e2e
DATABASE_URL="$TEST_DATABASE_URL" npm run db:deploy
npm run test:e2e -- --runInBand
```

### Deployment Health Checks

- `GET /health/live` is a side-effect-free liveness check.
- `GET /health/ready` checks required runtime dependencies without sending email.
- `GET /health` currently aliases readiness for platform compatibility.
- `GET /health/email` sends a synthetic Resend email to `HEALTH_CHECK_EMAIL_TO` and should only be used for explicit operational verification, not frequent uptime checks.

## Folder Structure

```
src/
  app.controller.ts        # Main controller
  app.module.ts            # Root module
  app.service.ts           # Main service
  main.ts                  # Entry point
  common/                  # Shared utilities, guards, interceptors
  config/                  # Configuration modules/services
  generated/               # Prisma generated types/models
  infrastructure/          # Logger, mail, payment, prisma services
  modules/                 # Feature modules (auth, barbers, booking, etc.)
  test/                    # End-to-end and unit tests
prisma/
  schema.prisma            # Database schema
  migrations/              # Migration files
```

## API Documentation

- OpenAPI/Swagger documentation is available at `/api` when the service is running.
- `openapi/openapi.json` is the canonical committed client contract.
- Regenerate it deterministically with `npm run openapi:generate`.
- Verify that the committed document matches the controllers and DTOs with `npm run openapi:check`.
- When the contract changes, synchronize it to client repositories and regenerate the affected web or mobile client. The current web copy lives at `erics-barbers-ui/api/api-spec.json`; mobile generation will consume the same API-owned artifact when its API layer is introduced.

The generation script supplies inert defaults for secrets and the database URL and does not connect to PostgreSQL. See [docs/openapi.md](docs/openapi.md) for the contract ownership, Mobile 1.0 coverage, compatibility procedure, and booking-specific semantics.

Browser authentication continues through the Next.js BFF and HttpOnly cookies. The mobile app will call this API directly using an explicit native token contract; the API must not infer the client from User-Agent or incidental headers.

## Authentication Notes

- See [docs/authentication.md](docs/authentication.md) for the current auth architecture, token types, refresh rotation, logout behavior, rate limits, and MFA status.

### Seeded administrator accounts

Set `ADMIN_EMAIL_ALLOWLIST` to a comma-separated list of approved addresses in the API's local `.env` and in the corresponding Railway API environment. Admin access requires an active, verified account with the admin role and an email on that environment's list. An empty list disables admin access.

Run `npm run db:admin:seed` against the intended database to create the listed accounts. The local booking seed and the isolated test fixture reset also provision allowlisted admins. The test reset preserves existing allowlisted admin accounts and their authentication records.

Seeded accounts start without a password. The account owner sets their initial password through the staff password-reset flow with email delivery enabled. Running the seed again preserves existing admin credentials and refuses to promote an existing customer or barber account.

## Contributing

Pull requests are welcome! For major changes, please open an issue first to discuss what you would like to change.

## License

MIT

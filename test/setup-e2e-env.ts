if (process.env.TEST_DATABASE_URL) {
  process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
}

process.env.JWT_SECRET = 'local-e2e-test-signing-key';
process.env.RESEND_API_KEY = 're_local_e2e_test_key';
process.env.CLIENT_BASE_URL = 'https://ui.example.test';
process.env.AUTOMATION_RESET_ENABLED = 'false';
process.env.EMAIL_OUTBOX_PROCESSOR_ENABLED = 'false';
process.env.AUTH_CLEANUP_JOBS_ENABLED = 'false';

import { getTestDatabaseUrl } from './helpers/testDatabaseUrl.js';

// Runs in each test worker BEFORE the app is imported, so src/config/env.ts
// sees the test database (dotenv never overrides variables already set).
process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = getTestDatabaseUrl();
process.env.JWT_ACCESS_SECRET ??= 'test_access_secret_that_is_long_enough_0123456789';
process.env.JWT_REFRESH_SECRET ??= 'test_refresh_secret_that_is_long_enough_0123456789';
// Never use the real Gemini key in tests: AI calls are mocked, and this fake
// key guarantees nothing could reach Google even if a mock were missing.
process.env.GEMINI_API_KEY = 'test-key-not-real';

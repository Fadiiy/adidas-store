'use strict';

const path = require('node:path');
const crypto = require('node:crypto');
const dotenv = require('dotenv');

const ROOT_DIR = path.resolve(__dirname, '../..');

function loadConfig(overrides = {}) {
  dotenv.config({ path: path.join(ROOT_DIR, '.env') });

  const env = { ...process.env, ...overrides };
  const nodeEnv = String(env.NODE_ENV || 'production').toLowerCase();
  const isProduction = nodeEnv === 'production';

  const sessionSecret = env.SESSION_SECRET || (isProduction ? '' : crypto.randomBytes(32).toString('hex'));
  const csrfSecret = env.CSRF_SECRET || (isProduction ? '' : crypto.randomBytes(32).toString('hex'));

  if (isProduction && (sessionSecret.length < 32 || sessionSecret.includes('REPLACE_WITH'))) {
    throw new Error('Fatal: SESSION_SECRET must be at least 32 characters in production.');
  }
  if (isProduction && (csrfSecret.length < 32 || csrfSecret.includes('REPLACE_WITH'))) {
    throw new Error('Fatal: CSRF_SECRET must be at least 32 characters in production.');
  }

  const databaseUrl = env.DATABASE_URL && !env.DATABASE_URL.includes('REPLACE_WITH') ? env.DATABASE_URL : '';
  const directUrl = env.DIRECT_URL && !env.DIRECT_URL.includes('REPLACE_WITH') ? env.DIRECT_URL : '';

  const corsOrigins = String(env.CORS_ORIGINS || 'http://localhost:3000,https://localhost:3000')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);

  return {
    rootDir: ROOT_DIR,
    nodeEnv,
    isProduction,
    port: Number(env.PORT || 3000),
    host: env.HOST || '127.0.0.1',
    enforceHttps: String(env.ENFORCE_HTTPS ?? (isProduction ? 'true' : 'false')) === 'true',
    trustProxy: env.TRUST_PROXY === 'false' ? false : Number(env.TRUST_PROXY || 1),
    corsOrigins,
    databaseUrl,
    directUrl,
    sessionSecret,
    csrfSecret,
    sessionTtlMs: Number(env.SESSION_TTL_MS || 8 * 60 * 60 * 1000),
    loginMaxAttempts: Number(env.LOGIN_MAX_ATTEMPTS || 5),
    loginWindowMs: Number(env.LOGIN_WINDOW_MS || 15 * 60 * 1000),
    loginLockoutMs: Number(env.LOGIN_LOCKOUT_MS || 15 * 60 * 1000),
    apiRateLimitMax: Number(env.API_RATE_LIMIT_MAX || 120),
    apiRateLimitWindowMs: Number(env.API_RATE_LIMIT_WINDOW_MS || 60 * 1000),
  };
}

module.exports = { loadConfig, ROOT_DIR };

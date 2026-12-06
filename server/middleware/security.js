'use strict';

const helmet = require('helmet');
const cors = require('cors');
const rateLimit = require('express-rate-limit');

const SAFE_HOST_RE = /^[a-zA-Z0-9.-]+(?::\d{1,5})?$/;

function createHelmetMiddleware(config) {
  return helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", 'https://fonts.googleapis.com'],
        fontSrc: ["'self'", 'https://fonts.gstatic.com'],
        imgSrc: ["'self'", 'data:'],
        connectSrc: ["'self'"],
        frameAncestors: ["'none'"],
        baseUri: ["'self'"],
        formAction: ["'self'"],
        objectSrc: ["'none'"],
        upgradeInsecureRequests: config.enforceHttps ? [] : null,
      },
    },
    hsts: config.enforceHttps
      ? { maxAge: 63072000, includeSubDomains: true, preload: true }
      : false,
    frameguard: { action: 'deny' },
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
    crossOriginOpenerPolicy: { policy: 'same-origin' },
    crossOriginResourcePolicy: { policy: 'same-origin' },
  });
}

function createHttpsRedirectMiddleware(config) {
  return (req, res, next) => {
    if (!config.enforceHttps) return next();
    const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
    if (isHttps) return next();

    const rawHost = String(req.headers.host || `${config.host}:${config.port}`);
    const safeHost = SAFE_HOST_RE.test(rawHost) ? rawHost : `${config.host}:${config.port}`;
    const safeUrl = String(req.originalUrl || '/').replace(/[\r\n]/g, '');
    return res.redirect(301, `https://${safeHost}${safeUrl}`);
  };
}

function createCorsMiddleware(config) {
  const allowlist = new Set(config.corsOrigins);
  return (req, res, next) => {
    const reqHost = req.get('host');
    const sameOriginHttp = reqHost ? `http://${reqHost}` : '';
    const sameOriginHttps = reqHost ? `https://${reqHost}` : '';

    return cors({
      origin(origin, callback) {
        if (!origin || origin === sameOriginHttp || origin === sameOriginHttps || allowlist.has(origin)) {
          return callback(null, true);
        }
        const err = new Error('CORS origin not allowed.');
        err.statusCode = 403;
        err.isOperational = true;
        return callback(err);
      },
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'X-CSRF-Token'],
      maxAge: 600,
    })(req, res, next);
  };
}

function createApiRateLimiter(config) {
  return rateLimit({
    windowMs: config.apiRateLimitWindowMs,
    limit: config.apiRateLimitMax,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many requests. Please slow down.' },
  });
}

function createAuthRateLimiter(config) {
  return rateLimit({
    windowMs: config.loginWindowMs,
    limit: Math.max(config.loginMaxAttempts * 3, 15),
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many authentication attempts from this IP. Please try again later.' },
  });
}

// Per-account brute-force lockout tracker (complements IP-based express-rate-limit)
class AccountLockoutTracker {
  constructor({ maxAttempts, windowMs, lockoutMs }) {
    this.maxAttempts = maxAttempts;
    this.windowMs = windowMs;
    this.lockoutMs = lockoutMs;
    this.map = new Map();
  }

  _prune(key, now) {
    const rec = this.map.get(key);
    if (!rec) return null;
    if (rec.lockedUntil && now < rec.lockedUntil) return rec;
    if (rec.lockedUntil && now >= rec.lockedUntil) {
      this.map.delete(key);
      return null;
    }
    rec.attempts = rec.attempts.filter((t) => now - t < this.windowMs);
    if (rec.attempts.length === 0) {
      this.map.delete(key);
      return null;
    }
    return rec;
  }

  check(email) {
    const now = Date.now();
    const rec = this._prune(email, now);
    if (!rec) return { allowed: true, retryAfterSec: 0 };
    if (rec.lockedUntil && now < rec.lockedUntil) {
      return { allowed: false, retryAfterSec: Math.ceil((rec.lockedUntil - now) / 1000) };
    }
    return { allowed: true, retryAfterSec: 0 };
  }

  recordFailure(email) {
    const now = Date.now();
    let rec = this._prune(email, now);
    if (!rec) {
      rec = { attempts: [], lockedUntil: 0 };
      this.map.set(email, rec);
    }
    rec.attempts.push(now);
    if (rec.attempts.length >= this.maxAttempts) {
      rec.lockedUntil = now + this.lockoutMs;
    }
    return this.check(email);
  }

  reset(email) {
    this.map.delete(email);
  }
}

module.exports = {
  createHelmetMiddleware,
  createHttpsRedirectMiddleware,
  createCorsMiddleware,
  createApiRateLimiter,
  createAuthRateLimiter,
  AccountLockoutTracker,
};

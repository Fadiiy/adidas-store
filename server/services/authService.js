'use strict';

const {
  hashPassword,
  verifyPassword,
  DUMMY_PASSWORD_HASH,
  generateSecureToken,
  hmacToken,
} = require('../utils/crypto');

function createAuthService({ config, repo, accountLockout }) {
  function establishSession(req, user) {
    return new Promise((resolve, reject) => {
      // Session fixation prevention: always regenerate Express session ID on login/register
      req.session.regenerate((err) => {
        if (err) return reject(err);
        const csrfToken = generateSecureToken(24);
        req.session.userId = user.id;
        req.session.role = user.role;
        req.session.csrfToken = csrfToken;
        req.session.uaHash = hmacToken(String(req.headers['user-agent'] || ''), config.sessionSecret);
        req.session.save((saveErr) => {
          if (saveErr) return reject(saveErr);
          resolve({ csrfToken });
        });
      });
    });
  }

  return {
    async register(req, { email, fullName, password }) {
      const existing = await repo.findUserByEmail(email);
      if (existing) {
        const err = new Error('An account with this email already exists.');
        err.statusCode = 409;
        err.isOperational = true;
        throw err;
      }

      // Always force CUSTOMER role on self-registration (prevents privilege escalation)
      const passwordHash = hashPassword(password);
      const user = await repo.createUser({ email, fullName, passwordHash, role: 'CUSTOMER' });
      const { csrfToken } = await establishSession(req, user);
      await repo.logAudit('USER_REGISTERED', user.id, req.ip, email);

      return { user, csrfToken };
    },

    async login(req, { email, password }) {
      const lockStatus = accountLockout.check(email);
      if (!lockStatus.allowed) {
        await repo.logAudit('LOGIN_ACCOUNT_LOCKED', null, req.ip, email);
        const err = new Error('Account temporarily locked due to repeated failed attempts. Try again later.');
        err.statusCode = 429;
        err.retryAfterSec = lockStatus.retryAfterSec;
        err.isOperational = true;
        throw err;
      }

      const user = await repo.findUserByEmail(email);
      // Constant-time verification even when user does not exist
      const valid = user
        ? verifyPassword(password, user.passwordHash)
        : (verifyPassword(password, DUMMY_PASSWORD_HASH), false);

      if (!valid || !user || !user.isActive) {
        const afterFail = accountLockout.recordFailure(email);
        await repo.logAudit('LOGIN_FAILED', user ? user.id : null, req.ip, email);
        if (!afterFail.allowed) {
          const err = new Error('Account temporarily locked due to repeated failed attempts. Try again later.');
          err.statusCode = 429;
          err.retryAfterSec = afterFail.retryAfterSec;
          err.isOperational = true;
          throw err;
        }
        const err = new Error('Invalid email or password.');
        err.statusCode = 401;
        err.isOperational = true;
        throw err;
      }

      accountLockout.reset(email);
      const { csrfToken } = await establishSession(req, user);
      await repo.logAudit('LOGIN_SUCCESS', user.id, req.ip, email);

      return {
        user: {
          id: user.id,
          email: user.email,
          fullName: user.fullName,
          role: user.role,
          isActive: user.isActive,
        },
        csrfToken,
      };
    },

    async logout(req) {
      const userId = req.user ? req.user.id : null;
      const email = req.user ? req.user.email : '';
      return new Promise((resolve) => {
        req.session.destroy(async () => {
          if (userId) {
            await repo.logAudit('LOGOUT', userId, req.ip, email).catch(() => {});
          }
          resolve();
        });
      });
    },

    async requestPasswordReset(req, { email }) {
      const user = await repo.findUserByEmail(email);
      if (user && user.isActive) {
        const rawToken = generateSecureToken(32);
        const tokenHash = hmacToken(rawToken, config.sessionSecret);
        await repo.createPasswordReset({
          tokenHash,
          userId: user.id,
          expiresAt: new Date(Date.now() + 15 * 60 * 1000),
        });
        await repo.logAudit('PASSWORD_RESET_REQUESTED', user.id, req.ip, email);
        // Never return rawToken in HTTP responses; dispatch via transactional email provider in production.
      }
      return { message: 'If an account matches that email, a password reset link has been sent.' };
    },

    async resetPassword(req, { token, newPassword }) {
      const tokenHash = hmacToken(token, config.sessionSecret);
      const record = await repo.findPasswordReset(tokenHash);
      if (!record || record.used || new Date() > new Date(record.expiresAt)) {
        const err = new Error('Invalid or expired reset token.');
        err.statusCode = 400;
        err.isOperational = true;
        throw err;
      }
      await repo.markPasswordResetUsed(tokenHash);
      await repo.updateUserPassword(record.userId, hashPassword(newPassword));
      await repo.logAudit('PASSWORD_RESET_COMPLETED', record.userId, req.ip, 'Password reset completed');
      return { message: 'Password updated successfully. Please sign in again.' };
    },
  };
}

module.exports = { createAuthService };

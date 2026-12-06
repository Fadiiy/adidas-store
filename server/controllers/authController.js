'use strict';

const {
  registerSchema,
  loginSchema,
  requestResetSchema,
  resetPasswordSchema,
  parseOrThrow,
} = require('../utils/validation');
const { sendSuccess } = require('../utils/response');

function getGuestCartToken(req) {
  const cookieHeader = String(req.headers.cookie || '');
  const match = cookieHeader.match(/(?:^|;\s*)adidas_cart_id=([^;]+)/);
  return match ? decodeURIComponent(match[1]) : null;
}

function createAuthController({ authService, storeService, config }) {
  return {
    async register(req, res, next) {
      try {
        const input = parseOrThrow(registerSchema, req.body);
        const result = await authService.register(req, input);
        const guestToken = getGuestCartToken(req);
        if (guestToken && storeService) {
          await storeService.mergeGuestCart(guestToken, result.user.id);
        }
        return sendSuccess(res, result, 'Account created successfully.', 201);
      } catch (err) {
        return next(err);
      }
    },

    async login(req, res, next) {
      try {
        const input = parseOrThrow(loginSchema, req.body);
        const result = await authService.login(req, input);
        const guestToken = getGuestCartToken(req);
        if (guestToken && storeService) {
          await storeService.mergeGuestCart(guestToken, result.user.id);
        }
        return sendSuccess(res, result, 'Signed in successfully.', 200);
      } catch (err) {
        if (err && err.retryAfterSec) {
          res.setHeader('Retry-After', String(err.retryAfterSec));
        }
        return next(err);
      }
    },

    me(req, res) {
      if (!req.user) {
        return sendSuccess(res, { authenticated: false, user: null, csrfToken: null }, 'Not authenticated.');
      }
      return sendSuccess(
        res,
        { authenticated: true, user: req.user, csrfToken: req.session.csrfToken || null },
        'Session active.'
      );
    },

    async logout(req, res, next) {
      try {
        await authService.logout(req);
        const cookieName = config.enforceHttps ? '__Host-adidas_sid' : 'adidas_sid';
        res.clearCookie(cookieName, {
          httpOnly: true,
          sameSite: 'strict',
          secure: config.enforceHttps,
          path: '/',
        });
        return sendSuccess(res, {}, 'Logged out successfully.');
      } catch (err) {
        return next(err);
      }
    },

    async requestReset(req, res, next) {
      try {
        const input = parseOrThrow(requestResetSchema, req.body);
        const result = await authService.requestPasswordReset(req, input);
        return sendSuccess(res, {}, result.message);
      } catch (err) {
        return next(err);
      }
    },

    async resetPassword(req, res, next) {
      try {
        const input = parseOrThrow(resetPasswordSchema, req.body);
        const result = await authService.resetPassword(req, input);
        return sendSuccess(res, {}, result.message);
      } catch (err) {
        return next(err);
      }
    },
  };
}

module.exports = { createAuthController };

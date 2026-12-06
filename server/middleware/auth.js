'use strict';

const { hmacToken, safeCompare } = require('../utils/crypto');

function createAuthMiddleware({ config, repo }) {
  async function attachSessionUser(req, res, next) {
    try {
      if (!req.session || !req.session.userId) {
        req.user = null;
        return next();
      }

      // Session hijacking check: verify User-Agent fingerprint matches session creation
      const currentUaHash = hmacToken(String(req.headers['user-agent'] || ''), config.sessionSecret);
      if (!req.session.uaHash || !safeCompare(req.session.uaHash, currentUaHash)) {
        req.session.destroy(() => {});
        req.user = null;
        return next();
      }

      const user = await repo.findUserById(req.session.userId);
      if (!user || !user.isActive) {
        req.session.destroy(() => {});
        req.user = null;
        return next();
      }

      req.user = user;
      return next();
    } catch (err) {
      return next(err);
    }
  }

  function requireAuth(req, res, next) {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    return next();
  }

  function requireAdmin(req, res, next) {
    if (!req.user) {
      repo.logAudit('ADMIN_UNAUTHENTICATED', null, req.ip, req.originalUrl).catch(() => {});
      return res.status(401).json({ error: 'Authentication required.' });
    }
    if (req.user.role !== 'ADMIN') {
      repo.logAudit('ADMIN_FORBIDDEN', req.user.id, req.ip, req.originalUrl).catch(() => {});
      return res.status(403).json({ error: 'Administrator privileges required.' });
    }
    return next();
  }

  function verifyCsrf(req, res, next) {
    if (!req.session || !req.session.csrfToken) {
      return res.status(403).json({ error: 'Invalid CSRF token.' });
    }
    const headerToken = String(req.headers['x-csrf-token'] || '');
    if (!safeCompare(headerToken, req.session.csrfToken)) {
      return res.status(403).json({ error: 'Invalid CSRF token.' });
    }
    return next();
  }

  return { attachSessionUser, requireAuth, requireAdmin, verifyCsrf };
}

module.exports = { createAuthMiddleware };

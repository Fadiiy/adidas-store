'use strict';

const express = require('express');

function createAuthRoutes({ authController, authMiddleware, authRateLimiter }) {
  const router = express.Router();

  router.post('/register', authRateLimiter, authController.register);
  router.post('/login', authRateLimiter, authController.login);
  router.get('/me', authController.me);
  router.post('/logout', authMiddleware.requireAuth, authMiddleware.verifyCsrf, authController.logout);
  router.post('/request-reset', authRateLimiter, authController.requestReset);
  router.post('/reset-password', authRateLimiter, authController.resetPassword);

  return router;
}

module.exports = { createAuthRoutes };

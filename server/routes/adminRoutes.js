'use strict';

const express = require('express');

function createAdminRoutes({ adminController, authMiddleware }) {
  const router = express.Router();

  router.use(authMiddleware.requireAdmin);

  router.get('/dashboard', adminController.getOverview);
  router.get('/overview', adminController.getOverview);

  router.get('/users', adminController.listUsers);
  router.patch('/users/:id', authMiddleware.verifyCsrf, adminController.updateUser);

  router.get('/products', adminController.listProducts);
  router.post('/products', authMiddleware.verifyCsrf, adminController.createProduct);
  router.patch('/products/:id', authMiddleware.verifyCsrf, adminController.updateProduct);
  router.delete('/products/:id', authMiddleware.verifyCsrf, adminController.deleteProduct);

  router.patch('/orders/:id/status', authMiddleware.verifyCsrf, adminController.updateOrderStatus);

  router.get('/returns', adminController.listReturns);
  router.patch('/returns/:id', authMiddleware.verifyCsrf, adminController.updateReturn);

  router.get('/coupons', adminController.listCoupons);
  router.post('/coupons', authMiddleware.verifyCsrf, adminController.createCoupon);

  router.get('/abandoned-carts', adminController.listAbandonedCarts);
  router.post('/abandoned-carts/:cartId/remind', authMiddleware.verifyCsrf, adminController.sendAbandonedReminder);

  router.get('/settings', adminController.getSettings);
  router.patch('/settings', authMiddleware.verifyCsrf, adminController.updateSetting);

  return router;
}

module.exports = { createAdminRoutes };

'use strict';

const express = require('express');

function createStoreRoutes({ storeController, authMiddleware }) {
  const router = express.Router();

  // Public catalog, brands, categories, compare, shipping, coupons, newsletter, tracking
  router.get('/brands', storeController.listBrands);
  router.get('/categories', storeController.listCategories);
  router.get('/products', storeController.listProducts);
  router.get('/products/slug/:id', storeController.getProduct);
  router.get('/products/:id', storeController.getProduct);
  router.get('/compare', storeController.compareProducts);
  router.get('/shipping/zones', storeController.listShippingZones);
  router.post('/coupons/validate', storeController.validateCoupon);
  router.post('/newsletter', storeController.subscribeNewsletter);
  router.get('/orders/track/:orderNumber', storeController.trackOrder);

  // Shopping Cart (supports both guest cookie cart and authenticated customer cart)
  router.get('/cart', storeController.getCart);
  router.post('/cart/items', storeController.addCartItem);
  router.patch('/cart/items/:id', storeController.updateCartItem);
  router.delete('/cart/items/:id', storeController.removeCartItem);

  // Checkout (supports both guest checkout and authenticated checkout; CSRF enforced when authenticated)
  router.post(
    '/checkout',
    (req, res, next) => (req.user ? authMiddleware.verifyCsrf(req, res, next) : next()),
    storeController.checkout
  );

  // Payment Gateway Signed Webhook (server-side HMAC signature verification)
  router.post('/payments/webhook', storeController.paymentWebhook);

  // Authenticated Customer Endpoints (IDOR + CSRF protected)
  router.get('/orders', authMiddleware.requireAuth, storeController.listOrders);
  router.post('/orders', authMiddleware.requireAuth, authMiddleware.verifyCsrf, storeController.createOrder);
  router.get('/orders/:id', authMiddleware.requireAuth, storeController.getOrder);
  router.delete('/orders/:id', authMiddleware.requireAuth, authMiddleware.verifyCsrf, storeController.cancelOrder);

  // Reviews & Returns
  router.post('/products/:id/reviews', authMiddleware.requireAuth, authMiddleware.verifyCsrf, storeController.createReview);
  router.post('/orders/:id/returns', authMiddleware.requireAuth, authMiddleware.verifyCsrf, storeController.createReturn);
  router.get('/returns', authMiddleware.requireAuth, storeController.listReturns);

  // Loyalty, Notifications, Profile, Wishlist
  router.get('/loyalty', authMiddleware.requireAuth, storeController.getLoyalty);
  router.get('/notifications', authMiddleware.requireAuth, storeController.listNotifications);
  router.patch('/profile', authMiddleware.requireAuth, authMiddleware.verifyCsrf, storeController.updateProfile);
  router.get('/wishlist', authMiddleware.requireAuth, storeController.listWishlist);
  router.post('/wishlist/toggle', authMiddleware.requireAuth, authMiddleware.verifyCsrf, storeController.toggleWishlist);

  return router;
}

module.exports = { createStoreRoutes };

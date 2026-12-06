'use strict';

const { appError } = require('../utils/response');

function createAdminService({ repo }) {
  return {
    getOverview: () => repo.getAdminOverview(),
    listUsers: () => repo.listAllUsers(),

    async updateUser(req, targetUserId, data) {
      if (targetUserId === req.user.id && data.role && data.role !== 'ADMIN') {
        throw appError('Administrators cannot demote their own account.', 400, 'SELF_DEMOTION_FORBIDDEN');
      }
      const updated = await repo.updateUserAdmin(targetUserId, data);
      await repo.logAudit('ADMIN_USER_UPDATED', req.user.id, req.ip, `Updated user ${targetUserId}`);
      return updated;
    },

    async listAllProducts() {
      const res = await repo.listProducts({ includeInactive: true, limit: 100 });
      return res.products || res;
    },

    async createProduct(req, data) {
      const product = await repo.createProductAdmin(data);
      await repo.logAudit('ADMIN_PRODUCT_CREATED', req.user.id, req.ip, `Created product ${product.id}`);
      return product;
    },

    async updateProduct(req, id, data) {
      const product = await repo.updateProductAdmin(id, data);
      await repo.logAudit('ADMIN_PRODUCT_UPDATED', req.user.id, req.ip, `Updated product ${id}`);
      return product;
    },

    async deleteProduct(req, id) {
      await repo.deleteProductAdmin(id);
      await repo.logAudit('ADMIN_PRODUCT_DEACTIVATED', req.user.id, req.ip, `Deactivated product ${id}`);
      return { message: 'Product deactivated.' };
    },

    async updateOrderStatus(req, orderId, status) {
      const order = await repo.updateOrderStatusAdmin(orderId, status);
      await repo.logAudit('ADMIN_ORDER_STATUS', req.user.id, req.ip, `Order #${orderId} -> ${status}`);
      return order;
    },

    listReturns: () => repo.listReturnsAdmin(),
    async updateReturn(req, returnId, data) {
      const rec = await repo.updateReturnAdmin(returnId, data);
      await repo.logAudit('ADMIN_RETURN_UPDATED', req.user.id, req.ip, `Return #${returnId} -> ${data.status}`);
      return rec;
    },

    listCoupons: () => repo.listCouponsAdmin(),
    async createCoupon(req, data) {
      const c = await repo.createCouponAdmin(data);
      await repo.logAudit('ADMIN_COUPON_CREATED', req.user.id, req.ip, `Coupon ${c.code}`);
      return c;
    },

    listAbandonedCarts: () => repo.listAbandonedCartsAdmin(),
    async sendAbandonedReminder(req, cartId) {
      const res = await repo.sendAbandonedCartReminderAdmin(cartId);
      await repo.logAudit('ADMIN_ABANDONED_REMINDER', req.user.id, req.ip, `Cart ${cartId}`);
      return res;
    },

    getSettings: () => repo.getSettingsAdmin(),
    async updateSetting(req, key, value) {
      const res = await repo.updateSettingAdmin(key, value);
      await repo.logAudit('ADMIN_SETTING_UPDATED', req.user.id, req.ip, `${key}=${value}`);
      return res;
    },
  };
}

module.exports = { createAdminService };

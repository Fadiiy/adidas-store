'use strict';

require('dotenv').config();
const { PrismaClient } = require('@prisma/client');
const { hashPassword } = require('../server/utils/crypto');
const {
  SEED_BRANDS,
  SEED_PRODUCTS,
  SEED_SHIPPING_ZONES,
  SEED_COUPONS,
  SEED_SETTINGS,
} = require('../server/db/seedData');

const prisma = new PrismaClient();

async function main() {
  for (const b of SEED_BRANDS) {
    await prisma.brand.upsert({ where: { id: b.id }, update: {}, create: b });
  }

  for (const p of SEED_PRODUCTS) {
    const totalStock = p.variants.reduce((sum, v) => sum + v.stock, 0);
    await prisma.product.upsert({
      where: { id: p.id },
      update: {},
      create: {
        id: p.id,
        slug: p.slug,
        name: p.name,
        brandId: p.brandId,
        category: p.category,
        originalPriceCents: p.originalPriceCents,
        priceCents: p.priceCents,
        discountPercent: p.discountPercent,
        rating: p.rating,
        reviewCount: p.reviewCount,
        tag: p.tag,
        image: p.image,
        swatches: p.swatches,
        sizes: p.sizes,
        description: p.description,
        specifications: p.specifications,
        stock: totalStock,
        isFeatured: p.isFeatured,
        isNewArrival: p.isNewArrival,
        isBestSeller: p.isBestSeller,
      },
    });

    const existingImages = await prisma.productImage.count({ where: { productId: p.id } });
    if (existingImages === 0) {
      await prisma.productImage.createMany({
        data: p.images.map((im) => ({ productId: p.id, ...im })),
      });
    }

    for (const v of p.variants) {
      await prisma.productVariant.upsert({
        where: { sku: v.sku },
        update: {},
        create: { productId: p.id, ...v },
      });
    }
  }

  for (const z of SEED_SHIPPING_ZONES) {
    await prisma.shippingZone.upsert({ where: { governorate: z.governorate }, update: {}, create: z });
  }

  for (const c of SEED_COUPONS) {
    await prisma.coupon.upsert({ where: { code: c.code }, update: {}, create: c });
  }

  for (const s of SEED_SETTINGS) {
    await prisma.storeSetting.upsert({ where: { key: s.key }, update: {}, create: s });
  }

  const adminEmail = (process.env.ADMIN_SEED_EMAIL || '').trim().toLowerCase();
  const adminPassword = process.env.ADMIN_SEED_PASSWORD || '';
  if (adminEmail && adminPassword && !adminPassword.includes('REPLACE_WITH')) {
    await prisma.user.upsert({
      where: { email: adminEmail },
      update: {},
      create: {
        email: adminEmail,
        fullName: 'Adidas Store Admin',
        passwordHash: hashPassword(adminPassword),
        role: 'ADMIN',
        emailVerified: true,
      },
    });
  }

  const customerEmail = (process.env.CUSTOMER_SEED_EMAIL || '').trim().toLowerCase();
  const customerPassword = process.env.CUSTOMER_SEED_PASSWORD || '';
  if (customerEmail && customerPassword && !customerPassword.includes('REPLACE_WITH')) {
    await prisma.user.upsert({
      where: { email: customerEmail },
      update: {},
      create: {
        email: customerEmail,
        fullName: 'Alex Runner',
        passwordHash: hashPassword(customerPassword),
        role: 'CUSTOMER',
        emailVerified: true,
      },
    });
  }

  console.log('Seed completed: brands, products, variants, shipping zones, coupons, settings, and accounts ready.');
}

main()
  .catch((err) => {
    console.error('Seed failed:', err.message);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

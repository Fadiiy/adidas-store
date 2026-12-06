-- E-Commerce Platform Upgrade Migration (Variants, Carts, Checkout, Payments, Coupons, Reviews, Returns, Shipping, Loyalty)
ALTER TYPE "ProductCategory" ADD VALUE IF NOT EXISTS 'ACCESSORIES';
ALTER TYPE "OrderStatus" ADD VALUE IF NOT EXISTS 'PENDING';
ALTER TYPE "OrderStatus" ADD VALUE IF NOT EXISTS 'OUT_FOR_DELIVERY';
ALTER TYPE "OrderStatus" ADD VALUE IF NOT EXISTS 'RETURNED';
ALTER TYPE "OrderStatus" ADD VALUE IF NOT EXISTS 'REFUNDED';

CREATE TYPE "PaymentMethod" AS ENUM ('COD', 'VISA', 'MASTERCARD', 'LOCAL_WALLET');
CREATE TYPE "PaymentStatus" AS ENUM ('PENDING', 'PAID', 'FAILED', 'REFUNDED');
CREATE TYPE "CouponType" AS ENUM ('PERCENTAGE', 'FIXED', 'FREE_SHIPPING');
CREATE TYPE "ReturnType" AS ENUM ('RETURN', 'SIZE_EXCHANGE', 'COLOR_EXCHANGE');
CREATE TYPE "ReturnStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'COMPLETED', 'REFUNDED');

ALTER TABLE "users"
  ADD COLUMN IF NOT EXISTS "phone" TEXT,
  ADD COLUMN IF NOT EXISTS "email_verified" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "marketing_consent" BOOLEAN NOT NULL DEFAULT true;

CREATE TABLE IF NOT EXISTS "brands" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "name" TEXT NOT NULL UNIQUE,
  "slug" TEXT NOT NULL UNIQUE,
  "logo" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

INSERT INTO "brands" ("id", "name", "slug") VALUES ('adidas', 'adidas', 'adidas') ON CONFLICT DO NOTHING;

ALTER TABLE "products"
  ADD COLUMN IF NOT EXISTS "slug" TEXT,
  ADD COLUMN IF NOT EXISTS "brand_id" TEXT NOT NULL DEFAULT 'adidas',
  ADD COLUMN IF NOT EXISTS "original_price_cents" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "discount_percent" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "review_count" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "specifications" JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS "is_featured" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "is_new_arrival" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "is_best_seller" BOOLEAN NOT NULL DEFAULT false;

UPDATE "products" SET "slug" = "id", "original_price_cents" = "price_cents" WHERE "slug" IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS "products_slug_key" ON "products"("slug");

CREATE TABLE IF NOT EXISTS "product_images" (
  "id" SERIAL PRIMARY KEY,
  "product_id" TEXT NOT NULL REFERENCES "products"("id") ON DELETE CASCADE,
  "url" TEXT NOT NULL,
  "alt_text" TEXT NOT NULL,
  "sort_order" INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS "product_variants" (
  "id" SERIAL PRIMARY KEY,
  "product_id" TEXT NOT NULL REFERENCES "products"("id") ON DELETE CASCADE,
  "sku" TEXT NOT NULL UNIQUE,
  "color" TEXT NOT NULL,
  "color_hex" TEXT NOT NULL,
  "size" TEXT NOT NULL,
  "price_override_cents" INTEGER,
  "stock" INTEGER NOT NULL DEFAULT 10 CHECK ("stock" >= 0),
  "reserved_stock" INTEGER NOT NULL DEFAULT 0 CHECK ("reserved_stock" >= 0),
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE ("product_id", "color", "size")
);

CREATE TABLE IF NOT EXISTS "inventory_movements" (
  "id" SERIAL PRIMARY KEY,
  "variant_id" INTEGER NOT NULL REFERENCES "product_variants"("id") ON DELETE CASCADE,
  "delta" INTEGER NOT NULL,
  "reason" TEXT NOT NULL,
  "reference_id" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS "addresses" (
  "id" SERIAL PRIMARY KEY,
  "user_id" TEXT NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "label" TEXT NOT NULL DEFAULT 'Home',
  "full_name" TEXT NOT NULL,
  "phone" TEXT NOT NULL,
  "governorate" TEXT NOT NULL,
  "city" TEXT NOT NULL,
  "district" TEXT NOT NULL,
  "street" TEXT NOT NULL,
  "building" TEXT NOT NULL,
  "apartment" TEXT,
  "instructions" TEXT,
  "is_default" BOOLEAN NOT NULL DEFAULT false,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS "carts" (
  "id" TEXT PRIMARY KEY,
  "user_id" TEXT UNIQUE REFERENCES "users"("id") ON DELETE CASCADE,
  "guest_token" TEXT UNIQUE,
  "coupon_code" TEXT,
  "last_activity_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "reminder_sent_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS "cart_items" (
  "id" SERIAL PRIMARY KEY,
  "cart_id" TEXT NOT NULL REFERENCES "carts"("id") ON DELETE CASCADE,
  "product_id" TEXT NOT NULL REFERENCES "products"("id") ON DELETE CASCADE,
  "variant_id" INTEGER REFERENCES "product_variants"("id") ON DELETE SET NULL,
  "color" TEXT NOT NULL,
  "size" TEXT NOT NULL,
  "qty" INTEGER NOT NULL DEFAULT 1 CHECK ("qty" > 0),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE ("cart_id", "product_id", "color", "size")
);

CREATE TABLE IF NOT EXISTS "payments" (
  "id" TEXT PRIMARY KEY,
  "order_id" INTEGER NOT NULL REFERENCES "orders"("id") ON DELETE CASCADE,
  "provider" TEXT NOT NULL DEFAULT 'paymob',
  "method" "PaymentMethod" NOT NULL,
  "status" "PaymentStatus" NOT NULL DEFAULT 'PENDING',
  "amount_cents" INTEGER NOT NULL,
  "provider_ref" TEXT UNIQUE,
  "idempotency_key" TEXT NOT NULL UNIQUE,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS "coupons" (
  "id" SERIAL PRIMARY KEY,
  "code" TEXT NOT NULL UNIQUE,
  "type" "CouponType" NOT NULL,
  "value" INTEGER NOT NULL,
  "min_order_cents" INTEGER NOT NULL DEFAULT 0,
  "max_uses" INTEGER,
  "used_count" INTEGER NOT NULL DEFAULT 0,
  "category_scope" "ProductCategory",
  "product_id_scope" TEXT,
  "expires_at" TIMESTAMP(3),
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS "reviews" (
  "id" SERIAL PRIMARY KEY,
  "product_id" TEXT NOT NULL REFERENCES "products"("id") ON DELETE CASCADE,
  "user_id" TEXT NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "rating" INTEGER NOT NULL CHECK ("rating" BETWEEN 1 AND 5),
  "title" TEXT NOT NULL,
  "comment" TEXT NOT NULL,
  "verified_purchase" BOOLEAN NOT NULL DEFAULT false,
  "is_approved" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE ("product_id", "user_id")
);

CREATE TABLE IF NOT EXISTS "shipping_zones" (
  "id" SERIAL PRIMARY KEY,
  "governorate" TEXT NOT NULL UNIQUE,
  "zone_name" TEXT NOT NULL,
  "fee_cents" INTEGER NOT NULL,
  "free_threshold_cents" INTEGER NOT NULL DEFAULT 15000,
  "estimated_days" TEXT NOT NULL,
  "is_active" BOOLEAN NOT NULL DEFAULT true
);

CREATE TABLE IF NOT EXISTS "return_requests" (
  "id" SERIAL PRIMARY KEY,
  "order_id" INTEGER NOT NULL REFERENCES "orders"("id") ON DELETE CASCADE,
  "user_id" TEXT NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "type" "ReturnType" NOT NULL,
  "reason" TEXT NOT NULL,
  "details" TEXT,
  "requested_size" TEXT,
  "requested_color" TEXT,
  "status" "ReturnStatus" NOT NULL DEFAULT 'PENDING',
  "admin_note" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS "loyalty_accounts" (
  "id" SERIAL PRIMARY KEY,
  "user_id" TEXT NOT NULL UNIQUE REFERENCES "users"("id") ON DELETE CASCADE,
  "points" INTEGER NOT NULL DEFAULT 0,
  "tier" TEXT NOT NULL DEFAULT 'LEVEL 1',
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS "loyalty_transactions" (
  "id" SERIAL PRIMARY KEY,
  "account_id" INTEGER NOT NULL REFERENCES "loyalty_accounts"("id") ON DELETE CASCADE,
  "points" INTEGER NOT NULL,
  "reason" TEXT NOT NULL,
  "order_id" INTEGER,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS "notifications" (
  "id" SERIAL PRIMARY KEY,
  "user_id" TEXT NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "type" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "message" TEXT NOT NULL,
  "is_read" BOOLEAN NOT NULL DEFAULT false,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS "store_settings" (
  "key" TEXT PRIMARY KEY,
  "value" TEXT NOT NULL,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

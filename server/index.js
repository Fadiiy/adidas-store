'use strict';

const http = require('node:http');
const { loadConfig } = require('./config/env');
const { createPrismaRepository } = require('./db/prisma');
const { createMemoryRepository } = require('./db/memoryRepo');
const { createExpressApp } = require('./app');
const logger = require('./utils/logger');

async function startServer(overrides = {}, customRepo = null) {
  const config = loadConfig(overrides);
  let repo = customRepo;

  if (!repo) {
    if (config.databaseUrl) {
      repo = createPrismaRepository(config);
    } else {
      logger.warn('DATABASE_URL not set in .env — starting with in-memory repository for local preview. Configure Neon DATABASE_URL & DIRECT_URL in .env for PostgreSQL persistence.');
      repo = createMemoryRepository({
        adminEmail: process.env.ADMIN_SEED_EMAIL || 'admin@adidas-store.local',
        adminPassword: process.env.ADMIN_SEED_PASSWORD || 'Admin#3Stripes2026!',
        customerEmail: process.env.CUSTOMER_SEED_EMAIL || 'runner@adidas-store.local',
        customerPassword: process.env.CUSTOMER_SEED_PASSWORD || 'Runner#Velocity2026!',
      });
    }
  }

  const { app, cleanup } = createExpressApp({ config, repo });
  const server = http.createServer(app);

  await new Promise((resolve) => {
    server.listen(config.port, config.host, resolve);
  });

  const addr = server.address();
  const actualPort = typeof addr === 'object' && addr ? addr.port : config.port;

  return {
    app,
    server,
    repo,
    config,
    port: actualPort,
    close: () =>
      new Promise((resolve) => {
        server.close(async () => {
          await cleanup();
          resolve();
        });
      }),
  };
}

if (require.main === module) {
  startServer()
    .then(({ config, port, close }) => {
      logger.info('Adidas Full-Stack Express Server started', {
        host: config.host,
        port,
        env: config.nodeEnv,
        httpsEnforced: config.enforceHttps,
      });

      const shutdown = async (signal) => {
        logger.info(`Received ${signal}, shutting down gracefully...`);
        await close();
        process.exit(0);
      };
      process.on('SIGINT', () => shutdown('SIGINT'));
      process.on('SIGTERM', () => shutdown('SIGTERM'));
    })
    .catch((err) => {
      logger.error('Failed to start server', { message: err.message });
      process.exit(1);
    });
}

module.exports = { startServer };

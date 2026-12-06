'use strict';

const crypto = require('node:crypto');

// OWASP Password Storage Cheat Sheet recommendation for Argon2id (64 MiB, 3 passes, 1 lane)
const ARGON2_PARAMS = {
  memory: 65536,
  passes: 3,
  parallelism: 1,
  tagLength: 32,
};

function hashPassword(password) {
  if (typeof password !== 'string' || password.length === 0) {
    throw new Error('Password is required for hashing.');
  }
  const salt = crypto.randomBytes(16);
  const derived = crypto.argon2Sync('argon2id', {
    message: password,
    nonce: salt,
    ...ARGON2_PARAMS,
  });
  return `$argon2id$v=19$m=${ARGON2_PARAMS.memory},t=${ARGON2_PARAMS.passes},p=${ARGON2_PARAMS.parallelism}$${salt.toString('base64')}$${derived.toString('base64')}`;
}

function verifyPassword(password, storedHash) {
  if (typeof password !== 'string' || typeof storedHash !== 'string') return false;
  const parts = storedHash.split('$');
  if (parts.length !== 6 || parts[1] !== 'argon2id') return false;

  const params = Object.fromEntries(
    parts[3].split(',').map((pair) => {
      const [k, v] = pair.split('=');
      return [k, Number(v)];
    })
  );
  const salt = Buffer.from(parts[4], 'base64');
  const expected = Buffer.from(parts[5], 'base64');
  if (!salt.length || !expected.length) return false;

  const derived = crypto.argon2Sync('argon2id', {
    message: password,
    nonce: salt,
    memory: params.m || ARGON2_PARAMS.memory,
    passes: params.t || ARGON2_PARAMS.passes,
    parallelism: params.p || ARGON2_PARAMS.parallelism,
    tagLength: expected.length,
  });

  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

const DUMMY_PASSWORD_HASH = hashPassword('Dummy#TimingSafe!2026');

function generateSecureToken(bytes = 32) {
  return crypto.randomBytes(bytes).toString('base64url');
}

function hmacToken(token, secret) {
  return crypto.createHmac('sha256', secret).update(String(token)).digest('hex');
}

function safeCompare(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

module.exports = {
  hashPassword,
  verifyPassword,
  DUMMY_PASSWORD_HASH,
  generateSecureToken,
  hmacToken,
  safeCompare,
  escapeHtml,
};

'use strict';

const logger = require('../utils/logger');

function notFoundHandler(req, res) {
  res.status(404).json({
    success: false,
    message: 'Resource not found.',
    code: 'NOT_FOUND',
    error: 'Resource not found.',
  });
}

function errorHandler(config) {
  // eslint-disable-next-line no-unused-vars
  return (err, req, res, next) => {
    if (err && err.type === 'entity.too.large') {
      return res.status(413).json({
        success: false,
        message: 'Request payload too large.',
        code: 'PAYLOAD_TOO_LARGE',
        error: 'Request payload too large.',
      });
    }
    if (err && err.type === 'entity.parse.failed') {
      return res.status(400).json({
        success: false,
        message: 'Malformed JSON request body.',
        code: 'MALFORMED_JSON',
        error: 'Malformed JSON request body.',
      });
    }

    const status = err && err.statusCode ? err.statusCode : 500;
    const isOperational = Boolean(err && err.isOperational);
    const code = (err && err.code) || (status >= 500 ? 'INTERNAL_ERROR' : 'REQUEST_ERROR');

    if (status >= 500 || !isOperational) {
      logger.error('Unhandled server error', {
        path: req.originalUrl,
        method: req.method,
        status,
        message: err ? err.message : 'Unknown error',
      });
    }

    const clientMessage =
      isOperational && status < 500
        ? err.message
        : config.isProduction
          ? 'Internal server error.'
          : err.message || 'Internal server error.';

    return res.status(status).json({
      success: false,
      message: clientMessage,
      code,
      error: clientMessage,
    });
  };
}

module.exports = { notFoundHandler, errorHandler };

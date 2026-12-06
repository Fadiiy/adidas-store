'use strict';

function sendSuccess(res, data = {}, message = 'Request completed successfully', statusCode = 200) {
  return res.status(statusCode).json({
    success: true,
    data,
    message,
  });
}

function sendError(res, message = 'Request failed', statusCode = 400, code = 'BAD_REQUEST') {
  return res.status(statusCode).json({
    success: false,
    message,
    code,
    error: message, // Backwards-compatible alias
  });
}

function appError(message, statusCode = 400, code = 'BAD_REQUEST') {
  const err = new Error(message);
  err.statusCode = statusCode;
  err.code = code;
  err.isOperational = true;
  return err;
}

module.exports = { sendSuccess, sendError, appError };

// Every error ends up here and becomes a clean JSON response: { message, errors?, code? }
// Express 5 catches errors thrown in async route handlers automatically.
import multer from 'multer';
import { env } from '../config/env.js';
import { AppError } from '../utils/AppError.js';

export function notFound(req, _res, next) {
  next(new AppError(`Route not found: ${req.method} ${req.originalUrl}`, 404));
}

// eslint-disable-next-line no-unused-vars
export function errorHandler(err, _req, res, _next) {
  let statusCode = err instanceof AppError ? err.statusCode : (err.statusCode ?? err.status ?? 500);
  let message = err.message || 'Something went wrong';
  let errors = err instanceof AppError ? err.errors : undefined;
  const code = err instanceof AppError ? err.code : undefined;

  if (err.name === 'CastError') {
    statusCode = 400;
    message = `Invalid value for ${err.path}`;
  } else if (err.name === 'ValidationError') {
    statusCode = 400;
    message = 'Please fix the highlighted fields';
    errors = Object.values(err.errors).map((e) => ({ field: e.path, message: e.message }));
  } else if (err.code === 11000) {
    statusCode = 409;
    message = Object.keys(err.keyPattern ?? {}).includes('email') ? 'An account with this email already exists' : 'This already exists';
  } else if (err.name === 'JsonWebTokenError') {
    statusCode = 401;
    message = 'Your session is not valid. Please log in again.';
  } else if (err.name === 'TokenExpiredError') {
    statusCode = 401;
    message = 'Your session has expired. Please log in again.';
  } else if (err.type === 'entity.parse.failed') {
    statusCode = 400;
    message = 'Request body is not valid JSON';
  } else if (err instanceof multer.MulterError) {
    statusCode = 400;
    message =
      {
        LIMIT_FILE_SIZE: 'The image must be 5 MB or smaller',
        LIMIT_FILE_COUNT: 'Send one image at a time',
        LIMIT_UNEXPECTED_FILE: 'Send one image in the field named "image"',
      }[err.code] ?? err.message;
  }

  if (statusCode >= 500) {
    console.error('💥 Unexpected error:', err);
    if (env.isProduction) message = 'Something went wrong on our side. Please try again.';
  }

  res.status(statusCode).json({
    message,
    ...(code && { code }),
    ...(errors?.length && { errors }),
    ...(!env.isProduction && statusCode >= 500 && { stack: err.stack }),
  });
}

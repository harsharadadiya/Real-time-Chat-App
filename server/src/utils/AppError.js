/**
 * An "expected" error with an HTTP status code.
 *   throw new AppError('Conversation not found', 404)
 * The error handler turns it into a clean JSON response.
 * errors: optional list of field problems: [{ field: 'email', message: 'Enter a valid email' }]
 */
export class AppError extends Error {
  constructor(message, statusCode = 500, { errors, code } = {}) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.errors = errors;
    this.code = code;
  }
}

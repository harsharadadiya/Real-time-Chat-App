// Checks request data with a Zod schema. Bad data stops here with a 400 and a list of problems.
import mongoose from 'mongoose';
import { AppError } from '../utils/AppError.js';

export const toFieldErrors = (issues) =>
  issues.map((issue) => ({ field: issue.path.map(String).join('.') || 'value', message: issue.message }));

/** Parse data with a schema, or throw a 400 AppError listing each problem */
export function parseOrThrow(schema, data, message = 'Please fix the highlighted fields') {
  const result = schema.safeParse(data);
  if (!result.success) throw new AppError(message, 400, { errors: toFieldErrors(result.error.issues) });
  return result.data;
}

export const validateBody = (schema) => (req, _res, next) => {
  req.body = parseOrThrow(schema, req.body ?? {});
  next();
};

// Express 5 does not allow replacing req.query, so the cleaned query goes to req.validatedQuery
export const validateQuery = (schema) => (req, _res, next) => {
  req.validatedQuery = parseOrThrow(schema, req.query ?? {}, 'Invalid query options');
  next();
};

/** Makes sure route params such as :id are real MongoDB ObjectIds */
export const validateIds =
  (...params) =>
  (req, _res, next) => {
    for (const p of params.length ? params : ['id']) {
      if (!mongoose.isValidObjectId(req.params[p])) throw new AppError(`Invalid ${p}`, 400);
    }
    next();
  };

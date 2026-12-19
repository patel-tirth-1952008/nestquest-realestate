import mongoose from 'mongoose';
import config from '../config.js';

export function notFoundHandler(req, res) {
  res.status(404).json({ error: `No route for ${req.method} ${req.path}` });
}

// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, _next) {
  let status = err.status || err.statusCode || 500;
  let message = err.expose ? err.message : 'Something went wrong on our side. Please try again.';
  let details = err.details;

  if (err instanceof mongoose.Error.ValidationError) {
    status = 400;
    details = { fields: Object.fromEntries(Object.entries(err.errors).map(([k, v]) => [k, v.message])) };
    message = Object.values(details.fields)[0] || 'Invalid input.';
  } else if (err instanceof mongoose.Error.CastError) {
    status = 400;
    message = 'Invalid id.';
  } else if (err.type === 'entity.parse.failed') {
    status = 400;
    message = 'Malformed JSON body.';
  } else if (err.type === 'entity.too.large') {
    status = 413;
    message = 'Request body is too large.';
  } else if (err.message === 'CORS_NOT_ALLOWED') {
    status = 403;
    message = 'Origin not allowed.';
  } else if (status >= 400 && status < 500 && !err.expose) {
    message = err.message || message;
  }

  if (status >= 500) console.error(`[error] ${req.method} ${req.originalUrl}`, err);
  const body = { error: message };
  if (typeof err.code === 'string' && err.expose) body.code = err.code;
  if (details) body.details = details;
  if (!config.isProd && status >= 500) body.stack = err.stack;
  res.status(status).json(body);
}

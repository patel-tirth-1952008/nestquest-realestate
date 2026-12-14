import { z } from 'zod';
import { badRequest } from '../lib/httpError.js';

/**
 * Validate and *replace* req.body / req.query / req.params with the parsed (typed, trimmed,
 * stripped-of-unknown-keys) value. Anything not in the schema never reaches a handler or a query.
 * Express 5 makes req.query a getter, so the parsed query is stored on req.valid.query.
 */
export const validate = (schemas) => (req, _res, next) => {
  req.valid = req.valid || {};
  for (const part of ['params', 'query', 'body']) {
    if (!schemas[part]) continue;
    const result = schemas[part].safeParse(req[part] ?? {});
    if (!result.success) {
      const fields = {};
      for (const issue of result.error.issues) {
        const key = issue.path.join('.') || part;
        fields[key] ||= issue.message;
      }
      const first = Object.values(fields)[0];
      throw badRequest(first || 'Invalid input.', { fields });
    }
    req.valid[part] = result.data;
    if (part === 'body') req.body = result.data;
  }
  next();
};

export { z };

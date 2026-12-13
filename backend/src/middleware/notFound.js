import { errorResponse } from '../utils/apiResponse.js';

export function notFoundHandler(req, res, next) {
  // If request is not an /api route and next handler exists (e.g. Vite SPA), pass through
  if (!req.originalUrl.startsWith('/api') && typeof next === 'function') {
    return next();
  }
  return errorResponse(res, `Cannot ${req.method} ${req.originalUrl} - Route not found`, 404);
}

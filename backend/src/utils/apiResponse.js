/**
 * Standardized API Response Envelopes
 */

export function successResponse(res, message = 'Operation completed successfully', data = {}, statusCode = 200) {
  const isObject = data && typeof data === 'object' && !Array.isArray(data);
  return res.status(statusCode).json({
    success: true,
    message,
    ...(isObject ? data : {}),
    data,
  });
}

export function errorResponse(res, message = 'An error occurred', statusCode = 500, errors = null) {
  const payload = {
    success: false,
    message,
  };

  if (errors) {
    payload.errors = errors;
  }

  return res.status(statusCode).json(payload);
}

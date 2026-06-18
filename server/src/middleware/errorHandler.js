export default function errorHandler(err, req, res, next) {
  console.error('[Error]', err);
  
  const statusCode = err.statusCode || err.status || 500;
  
  res.status(statusCode).json({
    success: false,
    error: {
      code: err.code || 'INTERNAL_ERROR',
      message: err.message || '服务器内部错误',
      ...(process.env.NODE_ENV !== 'production' && { stack: err.stack })
    }
  });
}

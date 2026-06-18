export default function styleValidator(err, req, res, next) {
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({
      success: false,
      error: {
        code: 'INVALID_JSON',
        message: 'JSON 解析失败，请检查语法是否正确',
        details: err.message
      }
    });
  }
  next(err);
}

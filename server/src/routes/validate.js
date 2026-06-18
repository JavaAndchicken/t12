import { Router } from 'express';
import { z } from 'zod';
import { validateMapboxStyle } from '../services/styleValidationService.js';

const router = Router();

const validateSchema = z.object({
  style: z.record(z.any(), 'style 必须是对象'),
  strict: z.boolean().optional().default(false)
});

router.post('/', async (req, res, next) => {
  try {
    const { style, strict } = validateSchema.parse(req.body);
    
    const result = validateMapboxStyle(style, strict);
    
    res.json({
      success: result.valid,
      data: {
        valid: result.valid,
        errors: result.errors,
        warnings: result.warnings,
        stats: result.stats
      }
    });
  } catch (err) {
    if (err.name === 'ZodError') {
      return res.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: '请求参数错误',
          details: err.issues.map(i => ({
            path: i.path.join('.'),
            message: i.message
          }))
        }
      });
    }
    next(err);
  }
});

export default router;

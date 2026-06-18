import { Router } from 'express';
import { z } from 'zod';
import { prerenderMap } from '../services/prerenderService.js';

const router = Router();

const prerenderSchema = z.object({
  style: z.record(z.any(), 'style 必须是对象'),
  viewport: z.object({
    center: z.array(z.number()).length(2, 'center 必须是 [lng, lat]'),
    zoom: z.number().min(0).max(24, 'zoom 范围 0-24'),
    bearing: z.number().optional().default(0),
    pitch: z.number().min(0).max(85).optional().default(0),
    width: z.number().int().positive().optional().default(800),
    height: z.number().int().positive().optional().default(600),
    padding: z.object({
      top: z.number().optional().default(0),
      bottom: z.number().optional().default(0),
      left: z.number().optional().default(0),
      right: z.number().optional().default(0)
    }).optional().default({ top: 0, bottom: 0, left: 0, right: 0 })
  }),
  tileServerUrl: z.string().url().optional().default('https://demotiles.maplibre.org/tiles/{z}/{x}/{y}.pbf'),
  timeout: z.number().int().positive().max(60000).optional().default(30000),
  format: z.enum(['png', 'jpeg', 'webp']).optional().default('png'),
  quality: z.number().min(1).max(100).optional().default(90)
});

router.post('/', async (req, res, next) => {
  try {
    const validated = prerenderSchema.parse(req.body);
    
    const result = await prerenderMap(validated);
    
    res.set({
      'Content-Type': `image/${validated.format}`,
      'Content-Disposition': `inline; filename="map-prerender-${Date.now()}.${validated.format}`,
      'X-Render-Time': result.renderTime + 'ms',
      'X-Cache-Hit': result.hitType || 'unknown',
      ...(result.styleHash && { 'X-Style-Hash': result.styleHash }),
      ...(result.error && { 'X-Render-Error': encodeURIComponent(result.error) })
    });
    
    res.send(result.buffer);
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

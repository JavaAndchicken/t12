import { Router } from 'express';
import { z } from 'zod';
import { compareStyles, formatDiffForHuman } from '../services/styleDiffService.js';
import { prerenderMap } from '../services/prerenderService.js';

const router = Router();

const diffCompareSchema = z.object({
  styleA: z.record(z.any(), 'styleA 必须是对象'),
  styleB: z.record(z.any(), 'styleB 必须是对象'),
  format: z.enum(['structured', 'human']).optional().default('structured')
});

router.post('/compare', async (req, res, next) => {
  try {
    const { styleA, styleB, format } = diffCompareSchema.parse(req.body);

    const result = compareStyles(styleA, styleB);

    if (format === 'human') {
      res.json({
        success: true,
        data: {
          summary: result.summary,
          humanText: formatDiffForHuman(result),
          structured: result
        }
      });
    } else {
      res.json({
        success: true,
        data: result
      });
    }
  } catch (err) {
    if (err.name === 'ZodError') {
      return res.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: '请求参数错误',
          details: err.issues.map((i) => ({
            path: i.path.join('.'),
            message: i.message
          }))
        }
      });
    }
    next(err);
  }
});

const diffVisualSchema = z.object({
  styleA: z.record(z.any()),
  styleB: z.record(z.any()),
  viewport: z.object({
    center: z.array(z.number()).length(2),
    zoom: z.number().min(0).max(24),
    bearing: z.number().optional().default(0),
    pitch: z.number().min(0).max(85).optional().default(0),
    width: z.number().int().positive().optional().default(800),
    height: z.number().int().positive().optional().default(600)
  }),
  tileServerUrl: z.string().url().optional().default('https://demotiles.maplibre.org/tiles/{z}/{x}/{y}.pbf'),
  timeout: z.number().int().positive().max(60000).optional().default(30000),
  format: z.enum(['png', 'jpeg', 'webp']).optional().default('png')
});

router.post('/visual', async (req, res, next) => {
  try {
    const { styleA, styleB, viewport, tileServerUrl, timeout, format } = diffVisualSchema.parse(req.body);

    const startTime = Date.now();

    const [renderA, renderB] = await Promise.all([
      prerenderMap({ style: styleA, viewport, tileServerUrl, timeout, format, quality: 90 }),
      prerenderMap({ style: styleB, viewport, tileServerUrl, timeout, format, quality: 90 })
    ]);

    const diffResult = compareStyles(styleA, styleB);

    const imageA = renderA.buffer.toString('base64');
    const imageB = renderB.buffer.toString('base64');

    res.json({
      success: true,
      data: {
        imageA: `data:image/${format};base64,${imageA}`,
        imageB: `data:image/${format};base64,${imageB}`,
        diff: diffResult,
        meta: {
          renderTimeA: renderA.renderTime,
          renderTimeB: renderB.renderTime,
          totalTime: Date.now() - startTime,
          cacheHitA: renderA.hitType,
          cacheHitB: renderB.hitType,
          sizeA: renderA.size,
          sizeB: renderB.size
        }
      }
    });
  } catch (err) {
    if (err.name === 'ZodError') {
      return res.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: '请求参数错误',
          details: err.issues.map((i) => ({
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

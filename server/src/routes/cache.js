import { Router } from 'express';
import { getCacheStats, clearAllCaches } from '../services/prerenderService.js';
import { validationCache } from '../services/styleValidationService.js';

const router = Router();

router.get('/stats', async (req, res) => {
  try {
    const prerenderStats = getCacheStats();
    
    let validationStats = null;
    try {
      if (validationCache && typeof validationCache.getStats === 'function') {
        validationStats = validationCache.getStats();
      }
    } catch (_) {}
    
    res.json({
      success: true,
      data: {
        prerender: prerenderStats,
        validation: validationStats,
        server: {
          uptime: process.uptime(),
          memory: process.memoryUsage(),
          pid: process.pid
        }
      }
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      error: { code: 'STATS_ERROR', message: err.message }
    });
  }
});

router.post('/clear', (req, res) => {
  try {
    const result = clearAllCaches();
    
    try {
      if (validationCache && typeof validationCache.clear === 'function') {
        validationCache.clear();
      }
    } catch (_) {}
    
    res.json({
      success: true,
      data: result
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      error: { code: 'CLEAR_ERROR', message: err.message }
    });
  }
});

export default router;

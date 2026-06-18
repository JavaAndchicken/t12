import { z } from 'zod';
import { LRUCache, hashStyle } from '../utils/cache.js';

const validationCache = new LRUCache({
  maxSize: 500,
  maxAge: 5 * 60 * 1000,
  name: 'validation'
});

export { validationCache };

const LayerSchema = z.object({
  id: z.string().min(1, '图层 id 不能为空'),
  type: z.enum(['fill', 'line', 'symbol', 'circle', 'heatmap', 'fill-extrusion', 'raster', 'hillshade', 'background'], {
    errorMap: () => ({ message: '无效的图层类型' })
  }),
  source: z.string().optional(),
  'source-layer': z.string().optional(),
  filter: z.array(z.any()).optional(),
  layout: z.record(z.any()).optional(),
  paint: z.record(z.any()).optional(),
  minzoom: z.number().min(0).max(24).optional(),
  maxzoom: z.number().min(0).max(24).optional(),
  metadata: z.record(z.any()).optional()
});

const SourceSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('vector'),
    url: z.string().optional(),
    tiles: z.array(z.string()).optional(),
    minzoom: z.number().min(0).max(24).optional(),
    maxzoom: z.number().min(0).max(24).optional(),
    bounds: z.array(z.number()).length(4).optional(),
    scheme: z.enum(['xyz', 'tms']).optional(),
    attribution: z.string().optional(),
    promoteId: z.union([z.string(), z.record(z.string())]).optional()
  }),
  z.object({
    type: z.literal('raster'),
    url: z.string().optional(),
    tiles: z.array(z.string()).optional(),
    minzoom: z.number().optional(),
    maxzoom: z.number().optional(),
    tileSize: z.number().optional(),
    bounds: z.array(z.number()).length(4).optional(),
    scheme: z.enum(['xyz', 'tms']).optional(),
    attribution: z.string().optional()
  }),
  z.object({
    type: z.literal('geojson'),
    data: z.any(),
    maxzoom: z.number().optional(),
    buffer: z.number().optional(),
    tolerance: z.number().optional(),
    cluster: z.boolean().optional(),
    clusterRadius: z.number().optional(),
    clusterMaxZoom: z.number().optional(),
    clusterMinPoints: z.number().optional(),
    clusterProperties: z.record(z.any()).optional(),
    lineMetrics: z.boolean().optional(),
    generateId: z.boolean().optional(),
    promoteId: z.union([z.string(), z.record(z.string())]).optional(),
    attribution: z.string().optional()
  }),
  z.object({
    type: z.literal('image'),
    url: z.string(),
    coordinates: z.array(z.array(z.number())).length(4)
  }),
  z.object({
    type: z.literal('video'),
    urls: z.array(z.string()),
    coordinates: z.array(z.array(z.number())).length(4)
  })
]);

export function validateMapboxStyle(style, strict = false) {
  const cacheKey = hashStyle(style) + ':strict=' + (strict ? '1' : '0');
  const cached = validationCache.get(cacheKey);
  if (cached) {
    return { ...cached, _fromCache: true };
  }

  const errors = [];
  const warnings = [];
  
  if (!style || typeof style !== 'object') {
    errors.push({ path: '', message: '样式必须是一个对象' });
    const badResult = { valid: false, errors, warnings, stats: null };
    validationCache.set(cacheKey, badResult);
    return badResult;
  }

  if (!style.version) {
    errors.push({ path: 'version', message: '缺少必填字段 version' });
  } else if (style.version !== 8) {
    warnings.push({ path: 'version', message: `当前推荐 version 为 8，实际为 ${style.version}` });
  }

  if (!style.sources || typeof style.sources !== 'object') {
    errors.push({ path: 'sources', message: '缺少必填字段 sources' });
  } else {
    const sourceEntries = Object.entries(style.sources);
    if (sourceEntries.length === 0) {
      warnings.push({ path: 'sources', message: 'sources 为空，地图可能无法正常显示' });
    }
    
    for (const [sourceId, source] of sourceEntries) {
      if (!source || typeof source !== 'object') {
        errors.push({ path: `sources.${sourceId}`, message: 'source 必须是对象' });
        continue;
      }
      
      if (!source.type) {
        errors.push({ path: `sources.${sourceId}.type`, message: '缺少必填字段 type' });
        continue;
      }
      
      try {
        SourceSchema.parse(source);
      } catch (e) {
        if (e.name === 'ZodError') {
          for (const issue of e.issues) {
            const msg = strict ? errors : warnings;
            msg.push({
              path: `sources.${sourceId}.${issue.path.join('.')}`,
              message: issue.message
            });
          }
        }
      }
    }
  }

  if (!style.layers || !Array.isArray(style.layers)) {
    errors.push({ path: 'layers', message: '缺少必填字段 layers 或不是数组' });
  } else {
    const layerIds = new Set();
    
    style.layers.forEach((layer, idx) => {
      const layerPath = `layers[${idx}]`;
      
      if (!layer || typeof layer !== 'object') {
        errors.push({ path: layerPath, message: '图层必须是对象' });
        return;
      }

      if (layer.id && layerIds.has(layer.id)) {
        errors.push({ path: `${layerPath}.id`, message: `图层 id 重复: ${layer.id}` });
      } else if (layer.id) {
        layerIds.add(layer.id);
      }
      
      try {
        LayerSchema.parse(layer);
      } catch (e) {
        if (e.name === 'ZodError') {
          for (const issue of e.issues) {
            const msgList = (issue.code === 'invalid_type' && issue.expected !== 'undefined') ? errors : warnings;
            msgList.push({
              path: `${layerPath}.${issue.path.join('.')}`,
              message: issue.message
            });
          }
        }
      }

      if (layer.type !== 'background' && !layer.source) {
        warnings.push({ path: `${layerPath}.source`, message: '非 background 图层缺少 source' });
      }
    });
  }

  if (style.sprite !== undefined && typeof style.sprite !== 'string' && style.sprite !== null) {
    warnings.push({ path: 'sprite', message: 'sprite 应该是字符串 URL 或 null' });
  }

  if (style.glyphs !== undefined && typeof style.glyphs !== 'string' && style.glyphs !== null) {
    warnings.push({ path: 'glyphs', message: 'glyphs 应该是字符串 URL 或 null' });
  }

  if (style.center !== undefined) {
    if (!Array.isArray(style.center) || style.center.length !== 2) {
      warnings.push({ path: 'center', message: 'center 应该是 [lng, lat] 数组' });
    }
  }

  if (style.bearing !== undefined && typeof style.bearing !== 'number') {
    warnings.push({ path: 'bearing', message: 'bearing 应该是数值（度数）' });
  }

  if (style.pitch !== undefined && (typeof style.pitch !== 'number' || style.pitch < 0 || style.pitch > 85)) {
    warnings.push({ path: 'pitch', message: 'pitch 应该在 0-85 度之间' });
  }

  const valid = errors.length === 0;
  const stats = {
    sourceCount: style.sources ? Object.keys(style.sources).length : 0,
    layerCount: style.layers ? style.layers.length : 0,
    layerTypes: style.layers ? countLayerTypes(style.layers) : {}
  };

  const result = { valid, errors, warnings, stats };
  validationCache.set(cacheKey, result);

  return result;
}

function countLayerTypes(layers) {
  const counts = {};
  for (const layer of layers) {
    if (layer.type) {
      counts[layer.type] = (counts[layer.type] || 0) + 1;
    }
  }
  return counts;
}

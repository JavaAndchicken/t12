import { categorizeChanges, DiffType } from './deepDiff.js';

let updateCounter = 0;

export function applyIncrementalUpdate(map, oldStyle, newStyle, changes) {
  const stats = {
    paintUpdates: 0,
    layoutUpdates: 0,
    filterUpdates: 0,
    layersAdded: 0,
    layersRemoved: 0,
    layersReordered: 0,
    fullReload: false,
    updateId: ++updateCounter,
    errors: []
  };

  if (!map || !map.getStyle) {
    stats.errors.push('Map instance is not ready');
    return { success: false, stats };
  }

  try {
    const categorized = categorizeChanges(changes);

    if (categorized.requiresFullReload) {
      stats.fullReload = true;
      map.setStyle(newStyle, { diff: false });
      return { success: true, stats, reason: 'source/sprite/glyphs changed, full reload required' };
    }

    for (const change of categorized.paintChanges) {
      try {
        if (change.paintProperty) {
          const layer = map.getLayer(change.layerId);
          if (layer) {
            map.setPaintProperty(change.layerId, change.paintProperty, change.newValue);
            stats.paintUpdates++;
          } else {
            stats.errors.push(`Layer not found: ${change.layerId}`);
          }
        } else {
          const paintObj = change.newValue || {};
          for (const [prop, value] of Object.entries(paintObj)) {
            if (map.getLayer(change.layerId)) {
              map.setPaintProperty(change.layerId, prop, value);
              stats.paintUpdates++;
            }
          }
        }
      } catch (e) {
        stats.errors.push(`Paint update failed for ${change.layerId}.${change.paintProperty}: ${e.message}`);
      }
    }

    for (const change of categorized.layoutChanges) {
      try {
        if (change.layoutProperty) {
          const layer = map.getLayer(change.layerId);
          if (layer) {
            map.setLayoutProperty(change.layerId, change.layoutProperty, change.newValue);
            stats.layoutUpdates++;
          } else {
            stats.errors.push(`Layer not found: ${change.layerId}`);
          }
        } else {
          const layoutObj = change.newValue || {};
          for (const [prop, value] of Object.entries(layoutObj)) {
            if (map.getLayer(change.layerId)) {
              map.setLayoutProperty(change.layerId, prop, value);
              stats.layoutUpdates++;
            }
          }
        }
      } catch (e) {
        stats.errors.push(`Layout update failed for ${change.layerId}.${change.layoutProperty}: ${e.message}`);
      }
    }

    for (const change of categorized.filterChanges) {
      try {
        if (map.getLayer(change.layerId)) {
          map.setFilter(change.layerId, change.newValue || null);
          stats.filterUpdates++;
        }
      } catch (e) {
        stats.errors.push(`Filter update failed for ${change.layerId}: ${e.message}`);
      }
    }

    for (const change of categorized.layerChanges) {
      try {
        if (change.propertyPath === 'minzoom' || change.propertyPath === 'maxzoom') {
          if (map.getLayer(change.layerId)) {
            const layer = newStyle.layers.find(l => l.id === change.layerId);
            if (layer) {
              map.setLayerZoomRange(change.layerId, layer.minzoom ?? 0, layer.maxzoom ?? 24);
            }
          }
        } else if (change.propertyPath.startsWith('metadata')) {
          continue;
        }
      } catch (e) {
        stats.errors.push(`Layer update failed: ${e.message}`);
      }
    }

    for (const change of categorized.layerAddRemove) {
      try {
        if (change.type === DiffType.REMOVED) {
          if (map.getLayer(change.arrayKey)) {
            map.removeLayer(change.arrayKey);
            stats.layersRemoved++;
          }
        } else if (change.type === DiffType.ADDED) {
          const newLayer = change.newValue;
          if (newLayer && !map.getLayer(newLayer.id)) {
            const insertIndex = change.index ?? newStyle.layers.findIndex(l => l.id === newLayer.id);
            const beforeId = findLayerBefore(newStyle, insertIndex, map);
            map.addLayer(newLayer, beforeId);
            stats.layersAdded++;
          }
        }
      } catch (e) {
        stats.errors.push(`Layer add/remove failed: ${e.message}`);
      }
    }

    if (categorized.layerOrderChange) {
      const newOrder = categorized.layerOrderChange.newValue;
      try {
        let reordered = 0;
        for (let i = 0; i < newOrder.length; i++) {
          const layerId = newOrder[i];
          const layer = map.getLayer(layerId);
          if (layer) {
            const beforeId = findLayerBefore(newStyle, i, map);
            try {
              map.moveLayer(layerId, beforeId);
              reordered++;
            } catch (e) {
              // ignore if already in place
            }
          }
        }
        stats.layersReordered = reordered;
      } catch (e) {
        stats.errors.push(`Layer reorder failed: ${e.message}`);
      }
    }

    return { success: true, stats };
  } catch (e) {
    console.error('[IncrementalUpdate] Critical error:', e);
    stats.errors.push(e.message);
    stats.fullReload = true;
    try {
      map.setStyle(newStyle, { diff: false });
    } catch (_) {}
    return { success: false, stats };
  }
}

function findLayerBefore(newStyle, currentIndex, map) {
  for (let i = currentIndex + 1; i < newStyle.layers.length; i++) {
    const candidate = newStyle.layers[i].id;
    if (map.getLayer(candidate)) {
      return candidate;
    }
  }
  return undefined;
}

export function canApplyIncrementally(changes) {
  const categorized = categorizeChanges(changes);
  return !categorized.requiresFullReload;
}

export function describeUpdate(stats) {
  const parts = [];
  if (stats.fullReload) {
    return '全量重载';
  }
  if (stats.paintUpdates > 0) parts.push(`更新${stats.paintUpdates}个paint属性`);
  if (stats.layoutUpdates > 0) parts.push(`更新${stats.layoutUpdates}个layout属性`);
  if (stats.filterUpdates > 0) parts.push(`更新${stats.filterUpdates}个过滤器`);
  if (stats.layersAdded > 0) parts.push(`新增${stats.layersAdded}个图层`);
  if (stats.layersRemoved > 0) parts.push(`移除${stats.layersRemoved}个图层`);
  if (stats.layersReordered > 0) parts.push(`重排${stats.layersReordered}个图层`);
  return parts.join('，') || '无变化';
}

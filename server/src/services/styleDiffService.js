export function compareStyles(styleA, styleB) {
  const result = {
    meta: {
      timestamp: Date.now(),
      styleAName: styleA.name || 'Style A',
      styleBName: styleB.name || 'Style B'
    },
    root: compareRootProps(styleA, styleB),
    sources: compareSources(styleA.sources, styleB.sources),
    layers: compareLayers(styleA.layers, styleB.layers),
    summary: null
  };

  result.summary = buildSummary(result);
  return result;
}

function compareRootProps(a, b) {
  const changes = [];
  const rootKeys = ['version', 'name', 'sprite', 'glyphs', 'center', 'zoom', 'bearing', 'pitch', 'light', 'terrain', 'transition'];

  for (const key of rootKeys) {
    const oldVal = a[key];
    const newVal = b[key];

    if (oldVal === undefined && newVal === undefined) continue;

    if (oldVal === undefined && newVal !== undefined) {
      changes.push({ key, type: 'added', newValue: newVal });
    } else if (oldVal !== undefined && newVal === undefined) {
      changes.push({ key, type: 'removed', oldValue: oldVal });
    } else if (!shallowEqual(oldVal, newVal)) {
      changes.push({ key, type: 'modified', oldValue: oldVal, newValue: newVal });
    }
  }

  return changes;
}

function compareSources(sourcesA, sourcesB) {
  const changes = [];
  sourcesA = sourcesA || {};
  sourcesB = sourcesB || {};

  const allKeys = new Set([...Object.keys(sourcesA), ...Object.keys(sourcesB)]);

  for (const id of allKeys) {
    const inA = id in sourcesA;
    const inB = id in sourcesB;

    if (!inA && inB) {
      changes.push({
        sourceId: id,
        type: 'added',
        source: sourcesB[id],
        propertyChanges: []
      });
    } else if (inA && !inB) {
      changes.push({
        sourceId: id,
        type: 'removed',
        source: sourcesA[id],
        propertyChanges: []
      });
    } else {
      const propChanges = diffObjectProperties(sourcesA[id], sourcesB[id]);
      if (propChanges.length > 0) {
        changes.push({
          sourceId: id,
          type: 'modified',
          propertyChanges: propChanges
        });
      }
    }
  }

  return changes;
}

function compareLayers(layersA, layersB) {
  const changes = [];
  layersA = layersA || [];
  layersB = layersB || [];

  const mapA = new Map(layersA.map((l) => [l.id, l]));
  const mapB = new Map(layersB.map((l) => [l.id, l]));

  const orderA = layersA.map((l) => l.id);
  const orderB = layersB.map((l) => l.id);

  for (const id of mapB.keys()) {
    if (!mapA.has(id)) {
      changes.push({
        layerId: id,
        type: 'added',
        layer: mapB.get(id),
        propertyChanges: [],
        paintChanges: [],
        layoutChanges: [],
        otherChanges: []
      });
    }
  }

  for (const id of mapA.keys()) {
    if (!mapB.has(id)) {
      changes.push({
        layerId: id,
        type: 'removed',
        layer: mapA.get(id),
        propertyChanges: [],
        paintChanges: [],
        layoutChanges: [],
        otherChanges: []
      });
    }
  }

  for (const id of mapA.keys()) {
    if (!mapB.has(id)) continue;

    const layerA = mapA.get(id);
    const layerB = mapB.get(id);

    const paintChanges = diffObjectProperties(layerA.paint || {}, layerB.paint || {});
    const layoutChanges = diffObjectProperties(layerA.layout || {}, layerB.layout || {});

    const otherKeys = ['type', 'source', 'source-layer', 'filter', 'minzoom', 'maxzoom', 'metadata'];
    const otherChanges = [];

    for (const key of otherKeys) {
      const oldVal = layerA[key];
      const newVal = layerB[key];

      if (oldVal === undefined && newVal === undefined) continue;

      if (oldVal === undefined && newVal !== undefined) {
        otherChanges.push({ key, type: 'added', newValue: newVal });
      } else if (oldVal !== undefined && newVal === undefined) {
        otherChanges.push({ key, type: 'removed', oldValue: oldVal });
      } else if (!shallowEqual(oldVal, newVal)) {
        otherChanges.push({ key, type: 'modified', oldValue: oldVal, newValue: newVal });
      }
    }

    const hasChanges = paintChanges.length > 0 || layoutChanges.length > 0 || otherChanges.length > 0;

    if (hasChanges) {
      changes.push({
        layerId: id,
        type: 'modified',
        propertyChanges: [...paintChanges, ...layoutChanges, ...otherChanges],
        paintChanges,
        layoutChanges,
        otherChanges
      });
    }
  }

  const orderChanged = orderA.join(',') !== orderB.join(',');
  if (orderChanged) {
    const movedLayers = detectReorder(orderA, orderB);
    for (const move of movedLayers) {
      if (!changes.find((c) => c.layerId === move.layerId)) {
        changes.push({
          layerId: move.layerId,
          type: 'reordered',
          propertyChanges: [{
            key: '_order',
            type: 'modified',
            oldValue: `位置 ${move.oldIndex}`,
            newValue: `位置 ${move.newIndex}`
          }],
          paintChanges: [],
          layoutChanges: [],
          otherChanges: [{
            key: '_order',
            type: 'modified',
            oldValue: `位置 ${move.oldIndex}`,
            newValue: `位置 ${move.newIndex}`
          }]
        });
      }
    }
  }

  changes.sort((a, b) => {
    const typeOrder = { removed: 0, added: 1, reordered: 2, modified: 3 };
    return (typeOrder[a.type] ?? 3) - (typeOrder[b.type] ?? 3);
  });

  return changes;
}

function diffObjectProperties(objA, objB) {
  const changes = [];
  const allKeys = new Set([...Object.keys(objA || {}), ...Object.keys(objB || {})]);

  for (const key of allKeys) {
    const oldVal = objA?.[key];
    const newVal = objB?.[key];

    if (oldVal === undefined && newVal !== undefined) {
      changes.push({ key, type: 'added', newValue: newVal });
    } else if (oldVal !== undefined && newVal === undefined) {
      changes.push({ key, type: 'removed', oldValue: oldVal });
    } else if (!shallowEqual(oldVal, newVal)) {
      changes.push({ key, type: 'modified', oldValue: oldVal, newValue: newVal });
    }
  }

  return changes;
}

function detectReorder(orderA, orderB) {
  const moves = [];
  const bSet = new Set(orderB);

  for (let i = 0; i < orderA.length; i++) {
    const id = orderA[i];
    if (!bSet.has(id)) continue;
    const newIndex = orderB.indexOf(id);
    if (i !== newIndex) {
      moves.push({ layerId: id, oldIndex: i, newIndex });
    }
  }

  return moves;
}

function shallowEqual(a, b) {
  if (a === b) return true;
  if (a == null || b == null) return false;
  if (typeof a !== typeof b) return false;
  if (typeof a !== 'object') return a === b;

  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a)) {
    if (a.length !== b.length) return false;
    return a.every((v, i) => shallowEqual(v, b[i]));
  }

  const keysA = Object.keys(a);
  const keysB = Object.keys(b);
  if (keysA.length !== keysB.length) return false;
  return keysA.every((k) => shallowEqual(a[k], b[k]));
}

function buildSummary(result) {
  const rootCount = result.root.length;
  const sourcesAdded = result.sources.filter((s) => s.type === 'added').length;
  const sourcesRemoved = result.sources.filter((s) => s.type === 'removed').length;
  const sourcesModified = result.sources.filter((s) => s.type === 'modified').length;
  const layersAdded = result.layers.filter((l) => l.type === 'added').length;
  const layersRemoved = result.layers.filter((l) => l.type === 'removed').length;
  const layersModified = result.layers.filter((l) => l.type === 'modified').length;
  const layersReordered = result.layers.filter((l) => l.type === 'reordered').length;

  let totalPaintChanges = 0;
  let totalLayoutChanges = 0;
  for (const l of result.layers) {
    if (l.type === 'modified') {
      totalPaintChanges += l.paintChanges.length;
      totalLayoutChanges += l.layoutChanges.length;
    }
  }

  const hasChanges = rootCount > 0 || sourcesAdded > 0 || sourcesRemoved > 0 ||
    sourcesModified > 0 || layersAdded > 0 || layersRemoved > 0 ||
    layersModified > 0 || layersReordered > 0;

  return {
    hasChanges,
    rootChanges: rootCount,
    sources: { added: sourcesAdded, removed: sourcesRemoved, modified: sourcesModified },
    layers: { added: layersAdded, removed: layersRemoved, modified: layersModified, reordered: layersReordered },
    paintChanges: totalPaintChanges,
    layoutChanges: totalLayoutChanges,
    totalChanges: rootCount + sourcesAdded + sourcesRemoved + sourcesModified +
      layersAdded + layersRemoved + layersModified + layersReordered +
      totalPaintChanges + totalLayoutChanges
  };
}

export function formatDiffForHuman(result) {
  const lines = [];
  const s = result.summary;

  if (!s.hasChanges) {
    lines.push('✅ 两个样式完全一致，没有差异');
    return lines.join('\n');
  }

  lines.push(`📊 共发现 ${s.totalChanges} 处差异`);
  lines.push('');

  if (s.rootChanges > 0) {
    lines.push(`── 根属性 (${s.rootChanges}) ──`);
    for (const c of result.root) {
      const arrow = c.type === 'added' ? '➕' : c.type === 'removed' ? '➖' : '✏️';
      lines.push(`  ${arrow} ${c.key}: ${formatVal(c.oldValue)} → ${formatVal(c.newValue)}`);
    }
    lines.push('');
  }

  if (s.sources.added + s.sources.removed + s.sources.modified > 0) {
    lines.push(`── 数据源 (新增${s.sources.added} 删除${s.sources.removed} 修改${s.sources.modified}) ──`);
    for (const c of result.sources) {
      const arrow = c.type === 'added' ? '➕' : c.type === 'removed' ? '➖' : '✏️';
      lines.push(`  ${arrow} ${c.sourceId}`);
      if (c.propertyChanges) {
        for (const pc of c.propertyChanges) {
          lines.push(`      ${pc.key}: ${formatVal(pc.oldValue)} → ${formatVal(pc.newValue)}`);
        }
      }
    }
    lines.push('');
  }

  if (s.layers.added + s.layers.removed + s.layers.modified + s.layers.reordered > 0) {
    lines.push(`── 图层 (新增${s.layers.added} 删除${s.layers.removed} 修改${s.layers.modified} 重排${s.layers.reordered}) ──`);
    for (const c of result.layers) {
      const arrow = c.type === 'added' ? '➕' : c.type === 'removed' ? '➖' :
        c.type === 'reordered' ? '↕️' : '✏️';
      const layerType = c.layer?.type || '';
      lines.push(`  ${arrow} ${c.layerId} (${layerType})`);

      if (c.paintChanges?.length > 0) {
        for (const pc of c.paintChanges) {
          lines.push(`      paint.${pc.key}: ${formatVal(pc.oldValue)} → ${formatVal(pc.newValue)}`);
        }
      }
      if (c.layoutChanges?.length > 0) {
        for (const pc of c.layoutChanges) {
          lines.push(`      layout.${pc.key}: ${formatVal(pc.oldValue)} → ${formatVal(pc.newValue)}`);
        }
      }
      if (c.otherChanges?.length > 0) {
        for (const pc of c.otherChanges) {
          lines.push(`      ${pc.key}: ${formatVal(pc.oldValue)} → ${formatVal(pc.newValue)}`);
        }
      }
    }
  }

  return lines.join('\n');
}

function formatVal(val) {
  if (val === undefined) return '(无)';
  if (val === null) return 'null';
  if (typeof val === 'object') {
    const str = JSON.stringify(val);
    return str.length > 60 ? str.slice(0, 57) + '...' : str;
  }
  return String(val);
}

export const DiffType = {
  ADDED: 'added',
  REMOVED: 'removed',
  MODIFIED: 'modified'
};

export function deepDiff(oldObj, newObj, path = '') {
  const changes = [];

  if (oldObj === null || newObj === null || oldObj === undefined || newObj === undefined) {
    if (oldObj !== newObj) {
      changes.push({
        path,
        type: DiffType.MODIFIED,
        oldValue: oldObj,
        newValue: newObj
      });
    }
    return changes;
  }

  const oldType = Array.isArray(oldObj) ? 'array' : typeof oldObj;
  const newType = Array.isArray(newObj) ? 'array' : typeof newObj;

  if (oldType !== newType) {
    changes.push({
      path,
      type: DiffType.MODIFIED,
      oldValue: oldObj,
      newValue: newObj
    });
    return changes;
  }

  if (oldType !== 'object' && oldType !== 'array') {
    if (!shallowEqual(oldObj, newObj)) {
      changes.push({
        path,
        type: DiffType.MODIFIED,
        oldValue: oldObj,
        newValue: newObj
      });
    }
    return changes;
  }

  if (oldType === 'array') {
    return diffArray(oldObj, newObj, path);
  }

  const oldKeys = Object.keys(oldObj);
  const newKeys = Object.keys(newObj);
  const allKeys = new Set([...oldKeys, ...newKeys]);

  for (const key of allKeys) {
    const childPath = path ? `${path}.${key}` : key;
    const inOld = oldKeys.includes(key);
    const inNew = newKeys.includes(key);

    if (!inOld && inNew) {
      changes.push({
        path: childPath,
        type: DiffType.ADDED,
        oldValue: undefined,
        newValue: newObj[key]
      });
    } else if (inOld && !inNew) {
      changes.push({
        path: childPath,
        type: DiffType.REMOVED,
        oldValue: oldObj[key],
        newValue: undefined
      });
    } else {
      const childDiffs = deepDiff(oldObj[key], newObj[key], childPath);
      changes.push(...childDiffs);
    }
  }

  return changes;
}

function diffArray(oldArr, newArr, path = '') {
  const changes = [];

  const canUseKey = oldArr.length > 0 && newArr.length > 0 &&
    typeof oldArr[0] === 'object' && oldArr[0] !== null &&
    typeof newArr[0] === 'object' && newArr[0] !== null &&
    'id' in oldArr[0] && 'id' in newArr[0];

  if (canUseKey) {
    return diffKeyedArray(oldArr, newArr, path);
  }

  if (oldArr.length !== newArr.length) {
    changes.push({
      path,
      type: DiffType.MODIFIED,
      oldValue: oldArr,
      newValue: newArr
    });
    return changes;
  }

  let hasDifferences = false;
  for (let i = 0; i < oldArr.length; i++) {
    const itemDiffs = deepDiff(oldArr[i], newArr[i], `${path}[${i}]`);
    if (itemDiffs.length > 0) {
      hasDifferences = true;
      changes.push(...itemDiffs);
    }
  }

  if (hasDifferences && !changes.every(c => c.type === DiffType.MODIFIED && c.path.includes('['))) {
    return [{
      path,
      type: DiffType.MODIFIED,
      oldValue: oldArr,
      newValue: newArr
    }];
  }

  return changes;
}

function diffKeyedArray(oldArr, newArr, path = '') {
  const changes = [];
  const oldMap = new Map(oldArr.map(item => [item.id, item]));
  const newMap = new Map(newArr.map(item => [item.id, item]));
  const newOrder = newArr.map(item => item.id);
  const oldOrder = oldArr.map(item => item.id);

  for (const id of newOrder) {
    if (!oldMap.has(id)) {
      changes.push({
        path: `${path}[${id}]`,
        type: DiffType.ADDED,
        oldValue: undefined,
        newValue: newMap.get(id),
        arrayKey: id,
        index: newOrder.indexOf(id)
      });
    }
  }

  for (const id of oldOrder) {
    if (!newMap.has(id)) {
      changes.push({
        path: `${path}[${id}]`,
        type: DiffType.REMOVED,
        oldValue: oldMap.get(id),
        newValue: undefined,
        arrayKey: id
      });
    }
  }

  for (const id of newOrder) {
    if (oldMap.has(id) && newMap.has(id)) {
      const itemDiffs = deepDiff(oldMap.get(id), newMap.get(id), `${path}[${id}]`);
      changes.push(...itemDiffs);
    }
  }

  const oldOrderStr = oldOrder.join(',');
  const newOrderStr = newOrder.join(',');
  if (oldOrderStr !== newOrderStr) {
    changes.push({
      path: path + '.__order__',
      type: DiffType.MODIFIED,
      oldValue: oldOrder,
      newValue: newOrder
    });
  }

  return changes;
}

export function shallowEqual(a, b) {
  if (a === b) return true;
  if (a == null || b == null) return false;
  if (typeof a !== typeof b) return false;
  if (typeof a !== 'object') return a === b;
  
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a)) {
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) {
      if (!shallowEqual(a[i], b[i])) return false;
    }
    return true;
  }
  
  const keysA = Object.keys(a);
  const keysB = Object.keys(b);
  if (keysA.length !== keysB.length) return false;
  for (const k of keysA) {
    if (!shallowEqual(a[k], b[k])) return false;
  }
  return true;
}

export function findLayerByPath(path) {
  const layerMatch = path.match(/^layers\[([^\]]+)\]/);
  if (layerMatch) {
    return layerMatch[1];
  }
  return null;
}

export function findSourceByPath(path) {
  const sourceMatch = path.match(/^sources\[([^\]]+)\]/);
  if (sourceMatch) {
    return sourceMatch[1];
  }
  return null;
}

export function getPropertyPath(path, arrayKey) {
  const layerMatch = path.match(/^layers\[([^\]]+)\](.*)$/);
  if (layerMatch) {
    const rest = layerMatch[2];
    if (rest.startsWith('.')) return rest.slice(1);
    if (rest.length === 0) return '';
  }
  return path;
}

export function categorizeChanges(changes) {
  const categorized = {
    rootChanges: [],
    sourceChanges: [],
    layerChanges: [],
    paintChanges: [],
    layoutChanges: [],
    filterChanges: [],
    layerAddRemove: [],
    layerOrderChange: null,
    requiresFullReload: false
  };

  for (const change of changes) {
    const { path } = change;

    if (path === '' || path.startsWith('version') || path.startsWith('name') ||
        path.startsWith('metadata') || path.startsWith('sprite') || path.startsWith('glyphs') ||
        path.startsWith('center') || path.startsWith('zoom') || path.startsWith('bearing') ||
        path.startsWith('pitch') || path.startsWith('bounds') || path.startsWith('light') ||
        path.startsWith('terrain')) {
      categorized.rootChanges.push(change);
      if (path === 'sprite' || path === 'glyphs' || path === 'terrain' || path === 'light') {
        categorized.requiresFullReload = true;
      }
      continue;
    }

    if (path.startsWith('sources')) {
      categorized.sourceChanges.push(change);
      categorized.requiresFullReload = true;
      continue;
    }

    if (path.startsWith('layers')) {
      const layerId = findLayerByPath(path);
      const propertyPath = getPropertyPath(path);

      if (change.type === DiffType.ADDED || change.type === DiffType.REMOVED) {
        categorized.layerAddRemove.push(change);
        continue;
      }

      if (propertyPath === '__order__') {
        categorized.layerOrderChange = change;
        continue;
      }

      if (propertyPath.startsWith('paint')) {
        categorized.paintChanges.push({
          ...change,
          layerId,
          paintProperty: propertyPath.startsWith('paint.') ? propertyPath.slice(6) : null
        });
        continue;
      }

      if (propertyPath.startsWith('layout')) {
        categorized.layoutChanges.push({
          ...change,
          layerId,
          layoutProperty: propertyPath.startsWith('layout.') ? propertyPath.slice(7) : null
        });
        continue;
      }

      if (propertyPath === 'filter' || propertyPath.startsWith('filter.')) {
        categorized.filterChanges.push({ ...change, layerId });
        continue;
      }

      categorized.layerChanges.push({ ...change, layerId, propertyPath });
    }
  }

  return categorized;
}

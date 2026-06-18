import crypto from 'crypto';

export function hashStyle(style, extraKey = '') {
  const styleStr = typeof style === 'string' ? style : JSON.stringify(style);
  const combined = extraKey ? `${styleStr}|${extraKey}` : styleStr;
  return crypto
    .createHash('md5')
    .update(combined)
    .digest('hex');
}

export function hashObject(obj) {
  return crypto
    .createHash('md5')
    .update(JSON.stringify(obj))
    .digest('hex');
}

export class LRUCache {
  constructor(options = {}) {
    this.maxSize = options.maxSize || 100;
    this.maxAge = options.maxAge || 0;
    this.cache = new Map();
    this.hits = 0;
    this.misses = 0;
    this.name = options.name || 'cache';
  }

  get(key) {
    const entry = this.cache.get(key);
    if (!entry) {
      this.misses++;
      return undefined;
    }

    if (this.maxAge > 0 && Date.now() - entry.createdAt > this.maxAge) {
      this.cache.delete(key);
      this.misses++;
      return undefined;
    }

    this.cache.delete(key);
    this.cache.set(key, entry);
    this.hits++;
    return entry.value;
  }

  set(key, value) {
    if (this.cache.has(key)) {
      this.cache.delete(key);
    }

    this.cache.set(key, {
      value,
      createdAt: Date.now()
    });

    if (this.cache.size > this.maxSize) {
      const firstKey = this.cache.keys().next().value;
      this.cache.delete(firstKey);
    }
  }

  has(key) {
    const entry = this.cache.get(key);
    if (!entry) return false;

    if (this.maxAge > 0 && Date.now() - entry.createdAt > this.maxAge) {
      this.cache.delete(key);
      return false;
    }

    return true;
  }

  delete(key) {
    return this.cache.delete(key);
  }

  clear() {
    this.cache.clear();
    this.hits = 0;
    this.misses = 0;
  }

  get size() {
    return this.cache.size;
  }

  getStats() {
    const total = this.hits + this.misses;
    return {
      name: this.name,
      size: this.cache.size,
      maxSize: this.maxSize,
      hits: this.hits,
      misses: this.misses,
      hitRate: total > 0 ? ((this.hits / total) * 100).toFixed(1) + '%' : 'N/A',
      maxAge: this.maxAge
    };
  }
}

import React, { useEffect, useRef, useCallback, useState } from 'react';
import maplibregl from 'maplibre-gl';
import useStore from '../store/workbenchStore.js';
import { deepDiff } from '../utils/deepDiff.js';
import { applyIncrementalUpdate, describeUpdate, canApplyIncrementally } from '../utils/incrementalUpdate.js';
import { validateStyle } from '../services/api.js';

let debounceTimer = null;
let lastAppliedStyle = null;

function MapPreview() {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const isMounting = useRef(true);
  const [updateBadge, setUpdateBadge] = useState(null);

  const {
    styleJson,
    styleText,
    lastValidStyle,
    isIncrementalMode,
    setMapInstance,
    setViewport,
    setStyleJson,
    setLastValidStyle,
    setValidation,
    setValidationLoading,
    setValidationError,
    setLastUpdate
  } = useStore();

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const initialStyle = JSON.parse(JSON.stringify(lastValidStyle));
    lastAppliedStyle = initialStyle;

    const map = new maplibregl.Map({
      container: containerRef.current,
      style: initialStyle,
      center: initialStyle.center || [0, 0],
      zoom: initialStyle.zoom ?? 0,
      bearing: initialStyle.bearing ?? 0,
      pitch: initialStyle.pitch ?? 0,
      antialias: true,
      preserveDrawingBuffer: true,
      fadeDuration: 100
    });

    map.addControl(new maplibregl.NavigationControl({ showCompass: true, visualizePitch: true }), 'top-right');
    map.addControl(new maplibregl.ScaleControl({ maxWidth: 120, unit: 'metric' }), 'bottom-left');
    map.addControl(new maplibregl.FullscreenControl(), 'top-right');

    map.on('load', () => {
      setMapInstance(map);
      isMounting.current = false;
    });

    map.on('move', () => {
      const c = map.getCenter();
      setViewport({
        center: [c.lng, c.lat],
        zoom: map.getZoom(),
        bearing: map.getBearing(),
        pitch: map.getPitch(),
        width: containerRef.current?.clientWidth || 0,
        height: containerRef.current?.clientHeight || 0
      });
    });

    map.on('resize', () => {
      setViewport({
        width: containerRef.current?.clientWidth || 0,
        height: containerRef.current?.clientHeight || 0
      });
    });

    mapRef.current = map;

    return () => {
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
        lastAppliedStyle = null;
      }
    };
  }, [setMapInstance, setViewport, lastValidStyle]);

  useEffect(() => {
    if (debounceTimer) clearTimeout(debounceTimer);
    debounceTimer = setTimeout(handleStyleChange, 400);

    return () => {
      if (debounceTimer) clearTimeout(debounceTimer);
    };
  }, [styleText]);

  const handleStyleChange = async () => {
    const { styleText: currentText } = useStore.getState();
    setValidationLoading(true);

    let parsed;
    try {
      parsed = JSON.parse(currentText);
      setStyleJson(parsed);
    } catch (e) {
      setValidation({
        valid: false,
        errors: [{ path: '', message: `JSON解析失败: ${e.message}` }],
        warnings: [],
        stats: null
      });
      setValidationError(e.message);
      return;
    }

    try {
      const result = await validateStyle(parsed, false);
      setValidation(result.data);

      if (!result.data.valid) {
        return;
      }

      updateMapStyle(parsed);
      setLastValidStyle(parsed);
    } catch (e) {
      setValidationError(e.message);
      updateMapStyle(parsed);
      setLastValidStyle(parsed);
    }
  };

  const updateMapStyle = useCallback((newStyle) => {
    const map = mapRef.current;
    if (!map || isMounting.current || !lastAppliedStyle) {
      if (map && !isMounting.current) {
        try {
          map.setStyle(newStyle, { diff: false });
          lastAppliedStyle = JSON.parse(JSON.stringify(newStyle));
          setLastUpdate({
            method: 'full',
            description: '首次加载（全量）',
            stats: { fullReload: true }
          });
          showUpdateBadge('全量加载');
        } catch (e) {
          console.error('Map setStyle failed:', e);
        }
      }
      return;
    }

    try {
      const changes = deepDiff(lastAppliedStyle, newStyle);
      
      if (changes.length === 0) {
        return;
      }

      let updateResult;
      const shouldIncremental = isIncrementalMode && canApplyIncrementally(changes);

      if (shouldIncremental) {
        updateResult = applyIncrementalUpdate(map, lastAppliedStyle, newStyle, changes);
        updateResult.method = updateResult.stats.fullReload ? 'fallback-full' : 'incremental';
      } else {
        map.setStyle(newStyle, { diff: false });
        updateResult = {
          success: true,
          method: 'full',
          stats: { fullReload: true, reason: !isIncrementalMode ? '增量模式关闭' : '变更涉及核心资源' }
        };
      }

      lastAppliedStyle = JSON.parse(JSON.stringify(newStyle));

      setLastUpdate(updateResult);
      showUpdateBadge(describeUpdate(updateResult.stats));
    } catch (e) {
      console.error('Style update failed, forcing full reload:', e);
      try {
        map.setStyle(newStyle, { diff: false });
        lastAppliedStyle = JSON.parse(JSON.stringify(newStyle));
        setLastUpdate({
          method: 'error-fallback',
          description: '错误降级：全量重载',
          error: e.message,
          stats: { fullReload: true }
        });
        showUpdateBadge('全量降级');
      } catch (e2) {
        console.error('Fatal map update error:', e2);
      }
    }
  }, [isIncrementalMode, setLastUpdate]);

  const showUpdateBadge = (text) => {
    setUpdateBadge(text);
    setTimeout(() => setUpdateBadge(null), 2000);
  };

  return (
    <>
      <div ref={containerRef} className="map-container" />

      <div className="map-overlay-top-left">
        <div className="viewport-info">
          <div>
            <span className="viewport-info-label">中心:</span>
            <span className="viewport-info-value">
              [{styleJson.center?.[0]?.toFixed?.(3) ?? 0}, {styleJson.center?.[1]?.toFixed?.(3) ?? 0}]
            </span>
          </div>
          <div>
            <span className="viewport-info-label">Zoom:</span>
            <span className="viewport-info-value">{(styleJson.zoom ?? 0).toFixed?.(2) ?? styleJson.zoom}</span>
          </div>
          <div>
            <span className="viewport-info-label">Bearing:</span>
            <span className="viewport-info-value">{styleJson.bearing ?? 0}°</span>
          </div>
          <div>
            <span className="viewport-info-label">Pitch:</span>
            <span className="viewport-info-value">{styleJson.pitch ?? 0}°</span>
          </div>
          <div style={{ borderTop: '1px solid rgba(255,255,255,0.08)', marginTop: 6, paddingTop: 6 }}>
            <span className="viewport-info-label">图层:</span>
            <span className="viewport-info-value">{styleJson.layers?.length || 0}</span>
            <span style={{ margin: '0 8px', color: '#666' }}>|</span>
            <span className="viewport-info-label">Source:</span>
            <span className="viewport-info-value">{Object.keys(styleJson.sources || {}).length}</span>
          </div>
        </div>
      </div>

      {updateBadge && (
        <div className="incremental-badge">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3">
            <polyline points="20 6 9 17 4 12"></polyline>
          </svg>
          {updateBadge}
        </div>
      )}
    </>
  );
}

export default MapPreview;

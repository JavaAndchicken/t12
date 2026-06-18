import React, { useEffect, useRef, useState, useCallback } from 'react';
import useStore from './store/workbenchStore.js';
import StyleEditor from './components/StyleEditor.jsx';
import MapPreview from './components/MapPreview.jsx';
import ValidationPanel from './components/ValidationPanel.jsx';
import PrerenderModal from './components/PrerenderModal.jsx';
import DiffMode from './components/DiffMode.jsx';
import { prerenderStyle, healthCheck } from './services/api.js';

function App() {
  const {
    styleJson,
    styleText,
    validation,
    validationLoading,
    viewport,
    lastUpdate,
    isIncrementalMode,
    serverStatus,
    activeMode,
    setIncrementalMode,
    resetToDefault,
    formatJson,
    setServerStatus,
    setPrerenderLoading,
    setPrerenderResult,
    setPrerenderError,
    clearPrerenderResult,
    setStyleText,
    setStyleJson,
    setActiveMode
  } = useStore();

  const [dividerActive, setDividerActive] = useState(false);
  const [leftWidth, setLeftWidth] = useState(50);
  const containerRef = useRef(null);
  const fileInputRef = useRef(null);

  useEffect(() => {
    const checkServer = async () => {
      const ok = await healthCheck();
      setServerStatus(ok ? 'online' : 'offline');
    };
    checkServer();
    const interval = setInterval(checkServer, 15000);
    return () => clearInterval(interval);
  }, [setServerStatus]);

  const handleDividerMouseDown = (e) => {
    setDividerActive(true);
    e.preventDefault();
  };

  useEffect(() => {
    if (!dividerActive) return;

    const handleMouseMove = (e) => {
      if (!containerRef.current) return;
      const rect = containerRef.current.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const pct = (x / rect.width) * 100;
      setLeftWidth(Math.min(Math.max(pct, 20), 80));
    };

    const handleMouseUp = () => setDividerActive(false);

    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', handleMouseUp);
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';

    return () => {
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
    };
  }, [dividerActive]);

  const handleValidateNow = useCallback(async () => {
    try {
      const parsed = JSON.parse(styleText);
      setStyleJson(parsed);
      const { validateStyle: runValidate } = await import('./services/api.js');
      const result = await runValidate(parsed, false);
      useStore.getState().setValidation(result.data);
    } catch (e) {
      useStore.getState().setValidation({
        valid: false,
        errors: [{ path: '', message: e.message }],
        warnings: [],
        stats: null
      });
    }
  }, [styleText, setStyleJson]);

  const handlePrerender = useCallback(async () => {
    clearPrerenderResult();
    setPrerenderLoading(true);

    try {
      const parsed = JSON.parse(styleText);
      const result = await prerenderStyle({
        style: parsed,
        viewport: {
          center: viewport.center,
          zoom: viewport.zoom,
          bearing: viewport.bearing,
          pitch: viewport.pitch,
          width: Math.min(viewport.width || 800, 1280),
          height: Math.min(viewport.height || 600, 900)
        },
        format: 'png',
        quality: 90,
        timeout: 45000
      });
      setPrerenderResult(result);
    } catch (e) {
      console.error('Prerender error:', e);
      setPrerenderError(e.message || '预渲染请求失败，请检查后端服务是否正常');
    }
  }, [styleText, viewport, clearPrerenderResult, setPrerenderLoading, setPrerenderResult, setPrerenderError]);

  const handleExport = useCallback(() => {
    try {
      let toExport;
      try {
        toExport = JSON.stringify(JSON.parse(styleText), null, 2);
      } catch {
        toExport = styleText;
      }
      const blob = new Blob([toExport], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `mapbox-style-${Date.now()}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (e) {
      alert('导出失败: ' + e.message);
    }
  }, [styleText]);

  const handleImportClick = () => fileInputRef.current?.click();

  const handleFileImport = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      setStyleJson(parsed);
      setStyleText(JSON.stringify(parsed, null, 2));
    } catch (err) {
      alert('导入失败: ' + err.message);
    } finally {
      e.target.value = '';
    }
  };

  const handleReset = () => {
    if (confirm('确定要重置为默认样式吗？当前的所有改动将丢失。')) {
      resetToDefault();
    }
  };

  const getStatusBadge = () => {
    if (validationLoading) {
      return (
        <span className="status-badge warning">
          <span className="loading-spinner"></span>
          正在验证
        </span>
      );
    }
    if (!validation) {
      return (
        <span className="status-badge warning">
          <span className="status-dot"></span>
          待编辑
        </span>
      );
    }
    if (validation.valid && validation.warnings.length === 0) {
      return (
        <span className="status-badge valid">
          <span className="status-dot"></span>
          样式有效
        </span>
      );
    }
    if (validation.valid && validation.warnings.length > 0) {
      return (
        <span className="status-badge warning">
          <span className="status-dot"></span>
          {validation.warnings.length} 警告
        </span>
      );
    }
    return (
      <span className="status-badge invalid">
        <span className="status-dot"></span>
        {validation.errors.length} 错误
      </span>
    );
  };

  return (
    <div className="app-root">
      <header className="app-header">
        <div className="app-title">
          <span className="app-title-icon">🗺️</span>
          Mapbox 样式工作台
          <span style={{
            fontSize: 11,
            fontWeight: 400,
            padding: '2px 8px',
            borderRadius: 10,
            background: 'rgba(255,255,255,0.08)',
            color: '#aaa',
            marginLeft: 4
          }}>
            v1.0
          </span>
        </div>

        {getStatusBadge()}

        <div className="mode-tab-bar">
          <button
            className={`mode-tab ${activeMode === 'editor' ? 'active' : ''}`}
            onClick={() => setActiveMode('editor')}
          >📝 编辑器</button>
          <button
            className={`mode-tab ${activeMode === 'diff' ? 'active' : ''}`}
            onClick={() => setActiveMode('diff')}
          >📊 Diff对比</button>
        </div>

        <span style={{
          fontSize: 11,
          color: serverStatus === 'online' ? '#48bb78' : '#f56565',
          display: 'inline-flex',
          alignItems: 'center',
          gap: 6
        }}>
          <span style={{
            width: 6, height: 6, borderRadius: '50%',
            background: serverStatus === 'online' ? '#48bb78' : '#f56565'
          }}></span>
          后端 {serverStatus === 'online' ? '在线' : serverStatus === 'unknown' ? '检测中' : '离线'}
        </span>

        <div className="header-spacer"></div>

        <label style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 8,
          fontSize: 12,
          color: '#ccc',
          cursor: 'pointer',
          padding: '4px 10px',
          borderRadius: 6,
          transition: 'background 0.15s',
          userSelect: 'none',
          background: isIncrementalMode ? 'rgba(72, 187, 120, 0.1)' : 'rgba(255,255,255,0.04)',
          border: `1px solid ${isIncrementalMode ? 'rgba(72, 187, 120, 0.3)' : 'rgba(255,255,255,0.08)'}`
        }} title="增量模式：只更新修改的图层属性；关闭则每次全量重载">
          <input
            type="checkbox"
            checked={isIncrementalMode}
            onChange={(e) => setIncrementalMode(e.target.checked)}
            style={{ accentColor: '#48bb78' }}
          />
          ⚡ 增量更新
        </label>

        <div className="header-actions">
          <button className="btn" onClick={handleImportClick} title="导入JSON文件">
            📂 导入
          </button>
          <button className="btn" onClick={handleExport} title="导出样式JSON">
            💾 导出
          </button>
          <button className="btn" onClick={() => formatJson()} title="格式化JSON (Alt+Shift+F)">
            {} 格式化
          </button>
          <button
            className="btn"
            onClick={handlePrerender}
            title="请求后端进行服务端预渲染"
            disabled={serverStatus !== 'online'}
          >
            🖼️ 预渲染
          </button>
          <button className="btn danger" onClick={handleReset} title="重置为默认样式">
            ↺ 重置
          </button>
        </div>
        <input
          ref={fileInputRef}
          type="file"
          accept="application/json,.json"
          onChange={handleFileImport}
          style={{ display: 'none' }}
        />
      </header>

      <div className="main-workbench" ref={containerRef}>
        {activeMode === 'editor' ? (
          <>
            <div className="panel panel-left" style={{ flex: `0 0 ${leftWidth}%`, maxWidth: `${leftWidth}%` }}>
              <div className="panel-header">
                <div className="panel-title">
                  <span className="panel-title-icon">📝</span>
                  样式编辑器
                </div>
                <div style={{
                  marginLeft: 'auto',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  fontSize: 11,
                  color: '#888'
                }}>
                  <span>JSON · Mapbox Style Spec v8</span>
                  <span style={{
                    padding: '2px 8px',
                    borderRadius: 4,
                    background: 'rgba(255,255,255,0.06)',
                    fontFamily: 'Consolas, Monaco, monospace',
                    color: '#aaa'
                  }}>
                    {styleText.length.toLocaleString()} chars
                  </span>
                </div>
              </div>
              <div className="panel-content" style={{ display: 'flex', flexDirection: 'column' }}>
                <div style={{ flex: 1, position: 'relative', minHeight: 0 }}>
                  <StyleEditor />
                </div>
                <ValidationPanel />
              </div>
            </div>

            <div
              className={`divider-handle ${dividerActive ? 'active' : ''}`}
              onMouseDown={handleDividerMouseDown}
            />

            <div className="panel" style={{ flex: `0 0 ${100 - leftWidth}%` }}>
              <div className="panel-header">
                <div className="panel-title">
                  <span className="panel-title-icon">🌍</span>
                  实时预览
                </div>
                <div style={{
                  marginLeft: 'auto',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 12,
                  fontSize: 11
                }}>
                  {lastUpdate && (
                    <span style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 6,
                      padding: '3px 10px',
                      borderRadius: 12,
                      background: lastUpdate.stats?.fullReload
                        ? 'rgba(237, 137, 54, 0.12)'
                        : 'rgba(72, 187, 120, 0.12)',
                      color: lastUpdate.stats?.fullReload ? '#ed8936' : '#48bb78',
                      border: `1px solid ${lastUpdate.stats?.fullReload ? 'rgba(237, 137, 54, 0.25)' : 'rgba(72, 187, 120, 0.25)'}`
                    }}>
                      <span style={{
                        width: 6, height: 6, borderRadius: '50%',
                        background: lastUpdate.stats?.fullReload ? '#ed8936' : '#48bb78'
                      }}></span>
                      {lastUpdate.method === 'incremental' ? '⚡ 增量' :
                       lastUpdate.method === 'full' ? '🔄 全量' :
                       lastUpdate.method === 'fallback-full' ? '⚠ 降级全量' :
                       lastUpdate.method === 'error-fallback' ? '❌ 错误降级' : '—'}
                      {lastUpdate.stats?.paintUpdates > 0 && ` paint:${lastUpdate.stats.paintUpdates}`}
                      {lastUpdate.stats?.layoutUpdates > 0 && ` layout:${lastUpdate.stats.layoutUpdates}`}
                      {lastUpdate.stats?.filterUpdates > 0 && ` filter:${lastUpdate.stats.filterUpdates}`}
                    </span>
                  )}
                  <span style={{ color: '#888', fontFamily: 'Consolas, Monaco, monospace' }}>
                    {viewport.width} × {viewport.height}
                  </span>
                </div>
              </div>
              <div className="panel-content">
                <MapPreview />
              </div>
            </div>
          </>
        ) : (
          <DiffMode />
        )}
      </div>

      <PrerenderModal />
    </div>
  );
}

export default App;

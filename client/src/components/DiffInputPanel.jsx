import React, { useCallback, useRef } from 'react';
import useStore from '../store/workbenchStore.js';

function DiffInputPanel() {
  const {
    diffStyleAText,
    diffStyleBText,
    setDiffStyleAText,
    setDiffStyleBText,
    setDiffStyleA,
    setDiffStyleB,
    diffLoading,
    styleJson,
    diffResult,
    diffVisualLoading,
    diffVisualResult,
    diffViewMode,
    setDiffViewMode,
    viewport,
    serverStatus
  } = useStore();

  const fileARef = useRef(null);
  const fileBRef = useRef(null);

  const handleTextChangeA = useCallback((e) => {
    setDiffStyleAText(e.target.value);
    try {
      const parsed = JSON.parse(e.target.value);
      setDiffStyleA(parsed);
    } catch {}
  }, [setDiffStyleAText, setDiffStyleA]);

  const handleTextChangeB = useCallback((e) => {
    setDiffStyleBText(e.target.value);
    try {
      const parsed = JSON.parse(e.target.value);
      setDiffStyleB(parsed);
    } catch {}
  }, [setDiffStyleBText, setDiffStyleB]);

  const handleFileImport = useCallback(async (e, side) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      if (side === 'A') {
        setDiffStyleAText(JSON.stringify(parsed, null, 2));
        setDiffStyleA(parsed);
      } else {
        setDiffStyleBText(JSON.stringify(parsed, null, 2));
        setDiffStyleB(parsed);
      }
    } catch (err) {
      alert('导入失败: ' + err.message);
    }
    e.target.value = '';
  }, [setDiffStyleAText, setDiffStyleA, setDiffStyleBText, setDiffStyleB]);

  const handleUseCurrent = useCallback(() => {
    const text = JSON.stringify(styleJson, null, 2);
    setDiffStyleAText(text);
    setDiffStyleA(styleJson);
  }, [styleJson, setDiffStyleAText, setDiffStyleA]);

  const handleCompare = useCallback(async () => {
    const { diffStyleA, diffStyleB, setDiffLoading, setDiffResult, setDiffError } = useStore.getState();
    if (!diffStyleA || !diffStyleB) {
      setDiffError('请先输入两个样式 JSON');
      return;
    }

    setDiffLoading(true);
    try {
      const { diffStyles } = await import('../services/api.js');
      const result = await diffStyles(diffStyleA, diffStyleB);
      setDiffResult(result.data);
    } catch (e) {
      setDiffError(e.message);
    }
  }, []);

  const handleVisualCompare = useCallback(async () => {
    const state = useStore.getState();
    const { diffStyleA, diffStyleB, setDiffVisualLoading, setDiffVisualResult, setDiffVisualError } = state;

    if (!diffStyleA || !diffStyleB) {
      setDiffVisualError('请先输入两个样式 JSON');
      return;
    }

    setDiffVisualLoading(true);
    try {
      const { diffVisual } = await import('../services/api.js');
      const result = await diffVisual({
        styleA: diffStyleA,
        styleB: diffStyleB,
        viewport: {
          center: viewport.center,
          zoom: viewport.zoom,
          bearing: viewport.bearing,
          pitch: viewport.pitch,
          width: Math.min(viewport.width || 800, 1280),
          height: Math.min(viewport.height || 600, 900)
        },
        timeout: 45000,
        format: 'png'
      });
      setDiffVisualResult(result.data);
    } catch (e) {
      setDiffVisualError(e.message);
    }
  }, [viewport]);

  return (
    <div className="diff-input-panel">
      <div className="diff-input-header">
        <h3>📊 样式 Diff 对比</h3>
        <div className="diff-input-actions">
          <button className="btn" onClick={handleUseCurrent} title="将当前编辑器的样式填入A侧">
            📋 用当前样式作A
          </button>
          <button
            className="btn primary"
            onClick={handleCompare}
            disabled={diffLoading}
          >
            {diffLoading ? <><span className="loading-spinner"></span> 分析中</> : '🔍 分析差异'}
          </button>
          <button
            className="btn primary"
            onClick={handleVisualCompare}
            disabled={diffVisualLoading || serverStatus !== 'online'}
          >
            {diffVisualLoading ? <><span className="loading-spinner"></span> 渲染中</> : '🖼️ 可视化对比'}
          </button>
          {(diffResult || diffVisualResult) && (
            <div className="diff-view-toggle">
              {diffResult && (
                <button
                  className={`btn ${!diffVisualResult ? 'primary' : ''}`}
                  onClick={() => setDiffViewMode('list')}
                >
                  📋 变更列表
                </button>
              )}
              {diffVisualResult && (
                <>
                  <button
                    className={`btn ${diffViewMode === 'split' ? 'primary' : ''}`}
                    onClick={() => setDiffViewMode('split')}
                  >
                    ⬜⬜ 分屏
                  </button>
                  <button
                    className={`btn ${diffViewMode === 'overlay' ? 'primary' : ''}`}
                    onClick={() => setDiffViewMode('overlay')}
                  >
                    🔀 叠加
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      </div>

      <div className="diff-input-grid">
        <div className="diff-input-side">
          <div className="diff-side-header">
            <span className="diff-side-label label-a">A - 基准样式</span>
            <button className="btn btn-sm" onClick={() => fileARef.current?.click()}>
              📂 导入
            </button>
            <input
              ref={fileARef}
              type="file"
              accept="application/json,.json"
              onChange={(e) => handleFileImport(e, 'A')}
              style={{ display: 'none' }}
            />
          </div>
          <textarea
            className="diff-textarea"
            value={diffStyleAText}
            onChange={handleTextChangeA}
            placeholder="粘贴样式A的JSON，或点击导入..."
            spellCheck={false}
          />
        </div>

        <div className="diff-input-divider">
          <div className="diff-vs-badge">VS</div>
        </div>

        <div className="diff-input-side">
          <div className="diff-side-header">
            <span className="diff-side-label label-b">B - 对比样式</span>
            <button className="btn btn-sm" onClick={() => fileBRef.current?.click()}>
              📂 导入
            </button>
            <input
              ref={fileBRef}
              type="file"
              accept="application/json,.json"
              onChange={(e) => handleFileImport(e, 'B')}
              style={{ display: 'none' }}
            />
          </div>
          <textarea
            className="diff-textarea"
            value={diffStyleBText}
            onChange={handleTextChangeB}
            placeholder="粘贴样式B的JSON，或点击导入..."
            spellCheck={false}
          />
        </div>
      </div>
    </div>
  );
}

export default DiffInputPanel;

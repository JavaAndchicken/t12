import React from 'react';
import useStore from '../store/workbenchStore.js';

function DiffResultPanel() {
  const { diffResult, diffError, diffVisualResult, diffVisualError, diffViewMode } = useStore();

  if (diffError) {
    return (
      <div className="diff-result-panel">
        <div className="diff-error-box">
          <span>❌</span> {diffError}
        </div>
      </div>
    );
  }

  if (diffVisualError && !diffVisualResult) {
    return (
      <div className="diff-result-panel">
        <div className="diff-error-box">
          <span>❌</span> {diffVisualError}
        </div>
      </div>
    );
  }

  if (!diffResult && !diffVisualResult) return null;

  const hasVisual = !!diffVisualResult;
  const hasList = !!diffResult;
  const showList = hasList && (!hasVisual || diffViewMode === 'list');
  const showVisual = hasVisual && diffViewMode !== 'list';

  const diffData = diffVisualResult?.diff || diffResult;
  const summary = diffData?.summary;

  return (
    <div className="diff-result-panel">
      {summary && (
        <div className="diff-summary-bar">
          {!summary.hasChanges ? (
            <span className="diff-summary-identical">✅ 两个样式完全一致</span>
          ) : (
            <div className="diff-summary-stats">
              <span className="stat-chip total">共 {summary.totalChanges} 处差异</span>
              {summary.layers.added > 0 && <span className="stat-chip added">+{summary.layers.added} 新增图层</span>}
              {summary.layers.removed > 0 && <span className="stat-chip removed">-{summary.layers.removed} 删除图层</span>}
              {summary.layers.modified > 0 && <span className="stat-chip modified">~{summary.layers.modified} 修改图层</span>}
              {summary.paintChanges > 0 && <span className="stat-chip paint">🎨 {summary.paintChanges} paint变更</span>}
              {summary.layoutChanges > 0 && <span className="stat-chip layout">📐 {summary.layoutChanges} layout变更</span>}
              {summary.sources.added + summary.sources.removed + summary.sources.modified > 0 && (
                <span className="stat-chip source">📡 {summary.sources.added + summary.sources.removed + summary.sources.modified} 数据源变更</span>
              )}
            </div>
          )}
        </div>
      )}

      {showVisual && diffVisualResult && (
        <div className={`diff-visual-container ${diffViewMode}`}>
          {diffViewMode === 'split' ? (
            <div className="diff-visual-split">
              <div className="diff-visual-side">
                <div className="diff-visual-label label-a">A - 基准</div>
                {diffVisualResult.imageA && (
                  <img src={diffVisualResult.imageA} alt="Style A" className="diff-visual-image" />
                )}
              </div>
              <div className="diff-visual-divider-line" />
              <div className="diff-visual-side">
                <div className="diff-visual-label label-b">B - 对比</div>
                {diffVisualResult.imageB && (
                  <img src={diffVisualResult.imageB} alt="Style B" className="diff-visual-image" />
                )}
              </div>
            </div>
          ) : (
            <div className="diff-visual-overlay">
              <div className="diff-visual-label label-a">A</div>
              <div className="diff-visual-label label-b">B</div>
              <div className="diff-visual-overlay-images">
                {diffVisualResult.imageA && (
                  <img src={diffVisualResult.imageA} alt="Style A" className="diff-visual-image overlay-a" />
                )}
                {diffVisualResult.imageB && (
                  <img src={diffVisualResult.imageB} alt="Style B" className="diff-visual-image overlay-b" />
                )}
              </div>
              <input
                type="range"
                className="diff-overlay-slider"
                min="0"
                max="100"
                defaultValue="50"
                onChange={(e) => {
                  const val = e.target.value;
                  const container = e.target.parentElement;
                  const imgB = container.querySelector('.overlay-b');
                  if (imgB) {
                    imgB.style.clipPath = `inset(0 0 0 ${val}%)`;
                  }
                  const imgA = container.querySelector('.overlay-a');
                  if (imgA) {
                    imgA.style.clipPath = `inset(0 ${100 - val}% 0 0)`;
                  }
                }}
              />
              <div className="diff-overlay-hint">拖动滑块对比 A / B</div>
            </div>
          )}

          {diffVisualResult.meta && (
            <div className="diff-visual-meta">
              <span>A渲染: {diffVisualResult.meta.renderTimeA}ms ({diffVisualResult.meta.cacheHitA})</span>
              <span>B渲染: {diffVisualResult.meta.renderTimeB}ms ({diffVisualResult.meta.cacheHitB})</span>
              <span>总耗时: {diffVisualResult.meta.totalTime}ms</span>
            </div>
          )}
        </div>
      )}

      {showList && diffData && (
        <div className="diff-list-container">
          {diffData.root && diffData.root.length > 0 && (
            <DiffSection title="根属性" icon="🏠" count={diffData.root.length}>
              {diffData.root.map((c, i) => (
                <DiffChangeItem key={i} change={c} prefix="" />
              ))}
            </DiffSection>
          )}

          {diffData.sources && diffData.sources.length > 0 && (
            <DiffSection title="数据源" icon="📡" count={diffData.sources.length}>
              {diffData.sources.map((c, i) => (
                <DiffSourceChange key={i} change={c} />
              ))}
            </DiffSection>
          )}

          {diffData.layers && diffData.layers.length > 0 && (
            <DiffSection title="图层" icon="🗺️" count={diffData.layers.length}>
              {diffData.layers.map((c, i) => (
                <DiffLayerChange key={i} change={c} />
              ))}
            </DiffSection>
          )}
        </div>
      )}
    </div>
  );
}

function DiffSection({ title, icon, count, children }) {
  return (
    <div className="diff-section">
      <div className="diff-section-header">
        <span>{icon} {title}</span>
        <span className="diff-section-count">{count}</span>
      </div>
      <div className="diff-section-body">{children}</div>
    </div>
  );
}

function DiffChangeItem({ change, prefix }) {
  const typeClass = change.type === 'added' ? 'added' : change.type === 'removed' ? 'removed' : 'modified';
  const typeIcon = change.type === 'added' ? '➕' : change.type === 'removed' ? '➖' : '✏️';
  const key = prefix ? `${prefix}.${change.key}` : change.key;

  return (
    <div className={`diff-change-item ${typeClass}`}>
      <span className="diff-change-icon">{typeIcon}</span>
      <span className="diff-change-key">{key}</span>
      <span className="diff-change-arrow">→</span>
      <span className="diff-change-values">
        {change.oldValue !== undefined && (
          <span className="diff-old-val">{formatVal(change.oldValue)}</span>
        )}
        {change.newValue !== undefined && (
          <span className="diff-new-val">{formatVal(change.newValue)}</span>
        )}
      </span>
    </div>
  );
}

function DiffSourceChange({ change }) {
  const typeClass = change.type;
  const typeIcon = change.type === 'added' ? '➕' : change.type === 'removed' ? '➖' : '✏️';

  return (
    <div className={`diff-change-group ${typeClass}`}>
      <div className="diff-group-header">
        <span className="diff-change-icon">{typeIcon}</span>
        <span className="diff-group-name">{change.sourceId}</span>
        <span className={`diff-type-badge ${typeClass}`}>{change.type}</span>
      </div>
      {change.propertyChanges?.map((pc, i) => (
        <DiffChangeItem key={i} change={pc} prefix="source" />
      ))}
    </div>
  );
}

function DiffLayerChange({ change }) {
  const typeClass = change.type;
  const typeIcon = change.type === 'added' ? '➕' : change.type === 'removed' ? '➖' :
    change.type === 'reordered' ? '↕️' : '✏️';
  const layerType = change.layer?.type || '';

  return (
    <div className={`diff-change-group ${typeClass}`}>
      <div className="diff-group-header">
        <span className="diff-change-icon">{typeIcon}</span>
        <span className="diff-group-name">{change.layerId}</span>
        <span className="diff-layer-type">{layerType}</span>
        <span className={`diff-type-badge ${typeClass}`}>{change.type}</span>
      </div>

      {change.paintChanges?.length > 0 && (
        <div className="diff-sub-group">
          <div className="diff-sub-label paint">paint</div>
          {change.paintChanges.map((pc, i) => (
            <DiffChangeItem key={i} change={pc} prefix="paint" />
          ))}
        </div>
      )}

      {change.layoutChanges?.length > 0 && (
        <div className="diff-sub-group">
          <div className="diff-sub-label layout">layout</div>
          {change.layoutChanges.map((pc, i) => (
            <DiffChangeItem key={i} change={pc} prefix="layout" />
          ))}
        </div>
      )}

      {change.otherChanges?.length > 0 && (
        <div className="diff-sub-group">
          <div className="diff-sub-label other">其他</div>
          {change.otherChanges.map((pc, i) => (
            <DiffChangeItem key={i} change={pc} prefix="" />
          ))}
        </div>
      )}
    </div>
  );
}

function formatVal(val) {
  if (val === undefined) return '(无)';
  if (val === null) return 'null';
  if (typeof val === 'object') {
    const str = JSON.stringify(val);
    return str.length > 50 ? str.slice(0, 47) + '...' : str;
  }
  return String(val);
}

export default DiffResultPanel;

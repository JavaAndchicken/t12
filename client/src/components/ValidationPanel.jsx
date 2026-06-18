import React from 'react';
import useStore from '../store/workbenchStore.js';

function ValidationPanel() {
  const { validation, validationLoading, validationError, editorInstance, styleText, monacoInstance } = useStore();

  if (!validation && !validationError) return null;

  const errors = validation?.errors || [];
  const warnings = validation?.warnings || [];
  const items = [...errors.map(e => ({ ...e, type: 'error' })), ...warnings.map(w => ({ ...w, type: 'warning' }))];

  const handleItemClick = (item) => {
    if (!editorInstance || !monacoInstance) return;

    try {
      const lines = styleText.split('\n');
      let targetLine = 1;

      if (item.path) {
        const parts = item.path.split(/[.\[\]]/).filter(Boolean);
        let idx = 0;
        let depth = 0;

        for (let i = 0; i < parts.length; i++) {
          const part = parts[i];
          for (let j = idx; j < lines.length; j++) {
            if (lines[j].includes(`"${part}"`) && countDepth(lines.slice(0, j).join('\n')) === depth) {
              targetLine = j + 1;
              idx = j + 1;
              depth = i + 1;
              break;
            }
          }
        }
      }

      editorInstance.revealLineInCenter(targetLine);
      editorInstance.setSelection(new monacoInstance.Selection(targetLine, 1, targetLine, 100));
      editorInstance.focus();
    } catch (e) {}
  };

  if (validationError) {
    return (
      <div className="validation-panel">
        <div className="validation-panel-header">
          <span style={{ color: '#f56565' }}>⚠ 解析错误</span>
        </div>
        <div className="validation-list">
          <div className="validation-item" style={{ cursor: 'default' }}>
            <div className="validation-icon error">!</div>
            <div className="validation-text">
              <div className="validation-msg">{validationError}</div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="validation-panel" style={{ borderTop: '1px solid rgba(72, 187, 120, 0.3)' }}>
        <div className="validation-panel-header" style={{ color: '#48bb78' }}>
          ✓ 样式验证通过
          {validation?.stats && (
            <span style={{ marginLeft: 'auto', opacity: 0.7, fontWeight: 'normal', color: '#888' }}>
              {validation.stats.sourceCount} 个数据源 · {validation.stats.layerCount} 个图层
            </span>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="validation-panel">
      <div className="validation-panel-header">
        <span>
          问题检查：
          <span style={{ color: '#f56565', margin: '0 4px 0 8px' }}>{errors.length} 错误</span>
          <span style={{ color: '#ed8936' }}>{warnings.length} 警告</span>
        </span>
        {validation?.stats && (
          <span style={{ marginLeft: 'auto', opacity: 0.6, fontWeight: 'normal', color: '#888' }}>
            {validation.stats.sourceCount} Source · {validation.stats.layerCount} Layers
          </span>
        )}
      </div>
      <div className="validation-list">
        {items.map((item, i) => (
          <div key={i} className="validation-item" onClick={() => handleItemClick(item)}>
            <div className={`validation-icon ${item.type}`}>
              {item.type === 'error' ? '!' : '⚠'}
            </div>
            <div className="validation-text">
              {item.path && <div className="validation-path">{item.path}</div>}
              <div className="validation-msg">{item.message}</div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function countDepth(str) {
  let depth = 0;
  let inString = false;
  let prevChar = '';
  for (const ch of str) {
    if (ch === '"' && prevChar !== '\\') inString = !inString;
    if (!inString) {
      if (ch === '{' || ch === '[') depth++;
      if (ch === '}' || ch === ']') depth--;
    }
    prevChar = ch;
  }
  return depth;
}

export default ValidationPanel;

import React from 'react';
import useStore from '../store/workbenchStore.js';
import DiffInputPanel from './DiffInputPanel.jsx';
import DiffResultPanel from './DiffResultPanel.jsx';

function DiffMode() {
  const { diffLoading, diffVisualLoading } = useStore();

  return (
    <div className="diff-mode-root">
      {(diffLoading || diffVisualLoading) && (
        <div className="diff-loading-bar">
          <div className="loading-spinner"></div>
          <span>{diffLoading ? '正在分析样式差异...' : '正在渲染两个样式...'}</span>
        </div>
      )}

      <DiffInputPanel />
      <DiffResultPanel />
    </div>
  );
}

export default DiffMode;

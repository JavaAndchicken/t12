import React, { useRef } from 'react';
import useStore from '../store/workbenchStore.js';

function PrerenderModal() {
  const {
    prerenderResult,
    prerenderLoading,
    prerenderError,
    clearPrerenderResult,
    formatJson
  } = useStore();

  const linkRef = useRef(null);

  if (!prerenderResult && !prerenderLoading && !prerenderError) return null;

  const handleDownload = () => {
    if (!prerenderResult?.url) return;
    const a = linkRef.current || document.createElement('a');
    a.href = prerenderResult.url;
    a.download = `map-prerender-${Date.now()}.${prerenderResult.format || 'png'}`;
    a.click();
  };

  const formatSize = (bytes) => {
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(2) + ' MB';
  };

  return (
    <div className="prerender-overlay" onClick={(e) => { if (e.target === e.currentTarget) clearPrerenderResult(); }}>
      <div className="prerender-modal" onClick={e => e.stopPropagation()}>
        <div className="prerender-header">
          <h3>🖼️ 服务端预渲染结果</h3>
          <button className="prerender-close" onClick={clearPrerenderResult} title="关闭">×</button>
        </div>
        <div className="prerender-body">
          {prerenderLoading && (
            <div style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '60px 20px',
              gap: 20,
              color: '#ccc'
            }}>
              <div className="loading-spinner" style={{ width: 32, height: 32, borderWidth: 3 }}></div>
              <div style={{ fontSize: 14 }}>正在服务端渲染地图...</div>
              <div style={{ fontSize: 12, color: '#888', maxWidth: 380, textAlign: 'center', lineHeight: 1.7 }}>
                后端使用无头浏览器加载样式、拉取矢量切片并合成静态图片。用于验证样式在服务端是否合法，以及导出底图。
              </div>
            </div>
          )}

          {prerenderError && !prerenderLoading && (
            <div style={{
              padding: 24,
              background: 'rgba(245, 101, 101, 0.08)',
              border: '1px solid rgba(245, 101, 101, 0.25)',
              borderRadius: 8,
              color: '#f56565'
            }}>
              <div style={{ fontSize: 15, fontWeight: 600, marginBottom: 10 }}>❌ 渲染失败</div>
              <div style={{ fontSize: 13, lineHeight: 1.7, fontFamily: 'Consolas, Monaco, monospace', whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
                {prerenderError}
              </div>
            </div>
          )}

          {prerenderResult && !prerenderLoading && (
            <>
              <div className="prerender-image-wrap">
                {prerenderResult.error ? (
                  <div style={{ color: '#ed8936', fontSize: 13, textAlign: 'center', maxWidth: 420, lineHeight: 1.8 }}>
                    ⚠️ 渲染过程中存在错误（已生成错误占位图）<br/>
                    <span style={{ fontSize: 12, color: '#999', fontFamily: 'Consolas, Monaco, monospace' }}>
                      {prerenderResult.error}
                    </span>
                  </div>
                ) : (
                  <img
                    src={prerenderResult.url}
                    alt="预渲染地图"
                    className="prerender-image"
                  />
                )}
              </div>

              <div className="prerender-meta">
                <div className="meta-item">
                  <div className="meta-label">渲染耗时</div>
                  <div className="meta-value" style={{ color: '#48bb78' }}>
                    {prerenderResult.renderTime ? `${prerenderResult.renderTime} ms` : '-'}
                  </div>
                </div>
                <div className="meta-item">
                  <div className="meta-label">缓存命中</div>
                  <div className="meta-value" style={{ 
                    color: prerenderResult.cacheHit === 'full' ? '#48bb78' :
                           prerenderResult.cacheHit === 'partial' ? '#4dd0e1' :
                           prerenderResult.cacheHit === 'partial-wait' ? '#4dd0e1' :
                           '#ed8936' 
                  }}>
                    {prerenderResult.cacheHit === 'full' ? '⚡ 完全' :
                     prerenderResult.cacheHit === 'partial' ? '🔄 部分' :
                     prerenderResult.cacheHit === 'partial-wait' ? '⏳ 等待' :
                     prerenderResult.cacheHit === 'cold' ? '❄️ 冷启动' :
                     prerenderResult.cacheHit || '-'}
                  </div>
                </div>
                <div className="meta-item">
                  <div className="meta-label">图片大小</div>
                  <div className="meta-value" style={{ color: '#4dd0e1' }}>
                    {prerenderResult.size ? formatSize(prerenderResult.size) : '-'}
                  </div>
                </div>
                <div className="meta-item">
                  <div className="meta-label">格式</div>
                  <div className="meta-value">{prerenderResult.format?.toUpperCase() || 'PNG'}</div>
                </div>
              </div>

              {prerenderResult.styleHash && (
                <div style={{
                  padding: '10px 14px',
                  background: 'rgba(0,0,0,0.2)',
                  borderRadius: 6,
                  fontFamily: 'Consolas, Monaco, monospace',
                  fontSize: 11,
                  color: '#888',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10
                }}>
                  <span>样式MD5:</span>
                  <code style={{ color: '#aaa', letterSpacing: 0.5 }}>
                    {prerenderResult.styleHash}
                  </code>
                </div>
              )}
            </>
          )}
        </div>
        <div className="prerender-footer">
          {prerenderResult && !prerenderLoading && (
            <>
              <button className="btn" onClick={() => { formatJson(); clearPrerenderResult(); }}>
                关闭
              </button>
              <button className="btn primary" onClick={handleDownload} disabled={!prerenderResult.url}>
                ⬇ 下载图片
              </button>
            </>
          )}
          {prerenderError && !prerenderLoading && (
            <button className="btn primary" onClick={clearPrerenderResult}>
              关闭
            </button>
          )}
          <a ref={linkRef} style={{ display: 'none' }} />
        </div>
      </div>
    </div>
  );
}

export default PrerenderModal;

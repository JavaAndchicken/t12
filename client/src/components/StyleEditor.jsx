import React, { useEffect, useRef, useCallback } from 'react';
import Editor from '@monaco-editor/react';
import useStore from '../store/workbenchStore.js';

function StyleEditor() {
  const {
    styleText,
    setStyleText,
    setEditorInstance,
    validation,
    validationLoading
  } = useStore();

  const decorationsRef = useRef([]);
  const monacoRef = useRef(null);
  const editorRef = useRef(null);

  const handleEditorDidMount = useCallback((editor, monaco) => {
    editorRef.current = editor;
    monacoRef.current = monaco;
    setEditorInstance(editor, monaco);

    monaco.languages.json.jsonDefaults.setDiagnosticsOptions({
      validate: true,
      allowComments: false,
      schemas: [],
      enableSchemaRequest: false
    });

    editor.addAction({
      id: 'format-json',
      label: '格式化 JSON',
      keybindings: [monaco.KeyMod.Shift | monaco.KeyMod.Alt | monaco.KeyCode.KeyF],
      run: () => {
        try {
          const value = editor.getModel().getValue();
          const parsed = JSON.parse(value);
          const formatted = JSON.stringify(parsed, null, 2);
          editor.getModel().setValue(formatted);
        } catch (e) {}
      }
    });
  }, [setEditorInstance]);

  const handleChange = useCallback((value) => {
    if (typeof value === 'string') {
      setStyleText(value);
    }
  }, [setStyleText]);

  useEffect(() => {
    if (!editorRef.current || !monacoRef.current || !validation) return;

    const monaco = monacoRef.current;
    const model = editorRef.current.getModel();
    if (!model) return;

    const allIssues = [
      ...(validation.errors || []).map(e => ({ ...e, severity: 'error' })),
      ...(validation.warnings || []).map(w => ({ ...w, severity: 'warning' }))
    ];

    const lineCount = model.getLineCount();

    const newDecorations = allIssues
      .filter(issue => issue.path)
      .map(issue => {
        const lineNum = findLineForPath(styleText, issue.path);
        const safeLine = Math.min(Math.max(lineNum || 1, 1), lineCount);

        return {
          range: new monaco.Range(safeLine, 1, safeLine, 100),
          options: {
            isWholeLine: true,
            glyphMarginClassName: issue.severity === 'error' ? 'glyph-error' : 'glyph-warning',
            glyphMarginHoverMessage: {
              value: `**${issue.severity.toUpperCase()}**: ${issue.message}`
            },
            linesDecorationsClassName: issue.severity === 'error'
              ? 'line-decoration-error'
              : 'line-decoration-warning',
            overviewRuler: {
              color: issue.severity === 'error' ? '#f56565' : '#ed8936',
              position: monaco.editor.OverviewRulerLane.Right
            }
          }
        };
      });

    const markers = allIssues
      .filter(issue => issue.path)
      .map(issue => {
        const lineNum = findLineForPath(styleText, issue.path);
        const safeLine = Math.min(Math.max(lineNum || 1, 1), lineCount);

        return {
          severity: issue.severity === 'error'
            ? monaco.MarkerSeverity.Error
            : monaco.MarkerSeverity.Warning,
          message: `${issue.message} [${issue.path}]`,
          startLineNumber: safeLine,
          endLineNumber: safeLine,
          startColumn: 1,
          endColumn: 100
        };
      });

    decorationsRef.current = editorRef.current.deltaDecorations(
      decorationsRef.current,
      newDecorations
    );

    monaco.editor.setModelMarkers(model, 'workbench-validator', markers);
  }, [validation, styleText]);

  return (
    <div className="editor-container">
      <Editor
        height="100%"
        defaultLanguage="json"
        value={styleText}
        onChange={handleChange}
        onMount={handleEditorDidMount}
        theme="vs-dark"
        loading={
          <div style={{ 
            display: 'flex', 
            alignItems: 'center', 
            justifyContent: 'center', 
            height: '100%', 
            color: '#888',
            fontSize: 13 
          }}>
            <span className="loading-spinner" style={{ marginRight: 10 }}></span>
            编辑器加载中...
          </div>
        }
        options={{
          minimap: { enabled: true, renderCharacters: false },
          fontSize: 12.5,
          fontFamily: 'Consolas, Monaco, "Courier New", monospace',
          lineHeight: 18,
          tabSize: 2,
          wordWrap: 'on',
          wrappingIndent: 'indent',
          glyphMargin: true,
          lineNumbers: 'on',
          renderLineHighlight: 'all',
          scrollBeyondLastLine: false,
          cursorBlinking: 'smooth',
          cursorSmoothCaretAnimation: 'on',
          smoothScrolling: true,
          bracketPairColorization: { enabled: true },
          guides: { bracketPairs: true },
          folding: true,
          foldingHighlight: true,
          formatOnPaste: true,
          autoClosingBrackets: 'always',
          autoClosingQuotes: 'always',
          matchBrackets: 'always',
          showFoldingControls: 'mouseover',
          padding: { top: 10, bottom: 10 },
          colorDecorators: true,
          find: { addExtraSpaceOnTop: false },
          quickSuggestions: { strings: true, comments: false, other: true },
          suggestOnTriggerCharacters: true,
          acceptSuggestionOnEnter: 'on',
          tabCompletion: 'on',
          hover: { enabled: true, delay: 200 }
        }}
      />
      <style>{`
        .glyph-error { background: #f56565; border-radius: 50%; margin: 8px 6px; width: 7px !important; height: 7px !important; }
        .glyph-warning { background: #ed8936; border-radius: 50%; margin: 8px 6px; width: 7px !important; height: 7px !important; }
        .line-decoration-error { background: rgba(245, 101, 101, 0.08); border-left: 3px solid #f56565; }
        .line-decoration-warning { background: rgba(237, 137, 54, 0.06); border-left: 3px solid #ed8936; }
        .monaco-editor .margin { background-color: #1e1e1e !important; }
        .monaco-editor .glyph-margin { width: 22px !important; }
        .monaco-editor { background-color: #1e1e1e !important; }
      `}</style>
    </div>
  );
}

function findLineForPath(text, path) {
  try {
    if (!path) return 1;
    const parts = path.split(/[.\[\]]/).filter(Boolean);
    if (parts.length === 0) return 1;

    const lines = text.split('\n');
    let currentObj = null;
    let lineIdx = 0;
    let depth = 0;
    let target = null;

    for (let i = 0; i < parts.length; i++) {
      const part = parts[i];
      const partStr = `"${part}"`;
      let found = false;

      for (let j = lineIdx; j < lines.length; j++) {
        const line = lines[j];
        if (line.includes(partStr) && countDepth(lines.slice(0, j).join('\n')) === depth) {
          target = j + 1;
          lineIdx = j + 1;
          depth = i + 1;
          found = true;
          break;
        }
      }
      if (!found) break;
    }

    return target || 1;
  } catch (e) {
    return 1;
  }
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

export default StyleEditor;

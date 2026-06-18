import { create } from 'zustand';
import DEFAULT_STYLE from '../data/defaultStyle.json';

const useStore = create((set, get) => ({
  styleJson: DEFAULT_STYLE,
  styleText: JSON.stringify(DEFAULT_STYLE, null, 2),
  lastValidStyle: DEFAULT_STYLE,

  validation: null,
  validationLoading: false,
  validationError: null,

  viewport: {
    center: DEFAULT_STYLE.center || [0, 0],
    zoom: DEFAULT_STYLE.zoom || 0,
    bearing: DEFAULT_STYLE.bearing || 0,
    pitch: DEFAULT_STYLE.pitch || 0,
    width: 800,
    height: 600
  },

  mapInstance: null,
  editorInstance: null,
  monacoInstance: null,

  lastUpdate: null,
  updateHistory: [],
  isIncrementalMode: true,

  prerenderResult: null,
  prerenderLoading: false,
  prerenderError: null,

  serverStatus: 'unknown',

  activeMode: 'editor',
  diffStyleA: null,
  diffStyleB: null,
  diffStyleAText: '',
  diffStyleBText: '',
  diffResult: null,
  diffLoading: false,
  diffError: null,
  diffVisualResult: null,
  diffVisualLoading: false,
  diffVisualError: null,
  diffViewMode: 'split',

  setActiveMode: (mode) => set({ activeMode: mode }),
  setDiffStyleA: (style) => set({ diffStyleA: style }),
  setDiffStyleB: (style) => set({ diffStyleB: style }),
  setDiffStyleAText: (text) => set({ diffStyleAText: text }),
  setDiffStyleBText: (text) => set({ diffStyleBText: text }),
  setDiffResult: (result) => set({ diffResult: result, diffLoading: false, diffError: null }),
  setDiffLoading: (loading) => set({ diffLoading: loading }),
  setDiffError: (error) => set({ diffError: error, diffLoading: false }),
  clearDiffResult: () => set({ diffResult: null, diffError: null, diffVisualResult: null, diffVisualError: null }),
  setDiffVisualResult: (result) => set({ diffVisualResult: result, diffVisualLoading: false, diffVisualError: null }),
  setDiffVisualLoading: (loading) => set({ diffVisualLoading: loading }),
  setDiffVisualError: (error) => set({ diffVisualError: error, diffVisualLoading: false }),
  setDiffViewMode: (mode) => set({ diffViewMode: mode }),

  setMapInstance: (map) => set({ mapInstance: map }),
  setEditorInstance: (editor, monaco) => set({ editorInstance: editor, monacoInstance: monaco }),

  setStyleText: (text) => set({ styleText: text }),
  setStyleJson: (style) => set({ styleJson: style }),
  setLastValidStyle: (style) => set({ lastValidStyle: style }),

  setViewport: (vp) => set((state) => ({
    viewport: { ...state.viewport, ...vp }
  })),

  setValidation: (validation) => set({ validation, validationLoading: false, validationError: null }),
  setValidationLoading: (loading) => set({ validationLoading: loading }),
  setValidationError: (error) => set({ validationError: error, validationLoading: false }),

  setLastUpdate: (update) => set((state) => ({
    lastUpdate: update,
    updateHistory: [
      { ...update, timestamp: Date.now() },
      ...state.updateHistory.slice(0, 49)
    ]
  })),

  setIncrementalMode: (enabled) => set({ isIncrementalMode: enabled }),

  setPrerenderResult: (result) => set({ prerenderResult: result, prerenderLoading: false, prerenderError: null }),
  setPrerenderLoading: (loading) => set({ prerenderLoading: loading }),
  setPrerenderError: (error) => set({ prerenderError: error, prerenderLoading: false }),
  clearPrerenderResult: () => set({ prerenderResult: null, prerenderError: null }),

  setServerStatus: (status) => set({ serverStatus: status }),

  resetToDefault: () => {
    set({
      styleJson: DEFAULT_STYLE,
      styleText: JSON.stringify(DEFAULT_STYLE, null, 2),
      lastValidStyle: DEFAULT_STYLE,
      validation: null,
      lastUpdate: null,
      updateHistory: []
    });
  },

  formatJson: () => {
    const { styleJson } = get();
    const formatted = JSON.stringify(styleJson, null, 2);
    set({ styleText: formatted });
    return formatted;
  }
}));

export default useStore;

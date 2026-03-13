import { create } from 'zustand';

interface UIState {
  showCommentSidebar: boolean;
  showVersionHistory: boolean;
  showShareModal: boolean;
  showFindReplace: boolean;
  isSuggestingMode: boolean;
  activeCommentId: string | null;
  darkMode: boolean;
  zoom: number;

  toggleCommentSidebar: () => void;
  toggleVersionHistory: () => void;
  toggleShareModal: () => void;
  toggleFindReplace: () => void;
  toggleSuggestingMode: () => void;
  setActiveCommentId: (id: string | null) => void;
  toggleDarkMode: () => void;
  setZoom: (zoom: number) => void;
}

export const useUIStore = create<UIState>((set) => ({
  showCommentSidebar: false,
  showVersionHistory: false,
  showShareModal: false,
  showFindReplace: false,
  isSuggestingMode: false,
  activeCommentId: null,
  darkMode: false,
  zoom: 100,

  toggleCommentSidebar: () =>
    set((state) => ({ showCommentSidebar: !state.showCommentSidebar })),
  toggleVersionHistory: () =>
    set((state) => ({ showVersionHistory: !state.showVersionHistory })),
  toggleShareModal: () =>
    set((state) => ({ showShareModal: !state.showShareModal })),
  toggleFindReplace: () =>
    set((state) => ({ showFindReplace: !state.showFindReplace })),
  toggleSuggestingMode: () =>
    set((state) => ({ isSuggestingMode: !state.isSuggestingMode })),
  setActiveCommentId: (activeCommentId) => set({ activeCommentId }),
  toggleDarkMode: () => set((state) => ({ darkMode: !state.darkMode })),
  setZoom: (zoom) => set({ zoom }),
}));

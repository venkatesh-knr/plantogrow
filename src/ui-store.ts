import { create } from 'zustand';
import type { NewItem } from './store';

interface UIState {
  /** quick capture sheet; optional preset (e.g. opened from a list) */
  capture: { preset?: Partial<NewItem> } | null;
  /** full editor: existing item id, or a draft for a new item */
  editor: { id?: string; draft?: NewItem } | null;
  focusId: string | null;
  /** the 1-minute "how it works" tour */
  tour: boolean;
  openTour: () => void;
  closeTour: () => void;
  toast: { text: string; at: number } | null;
  openCapture: (preset?: Partial<NewItem>) => void;
  closeCapture: () => void;
  openEditor: (arg: { id?: string; draft?: NewItem }) => void;
  closeEditor: () => void;
  startFocus: (id: string) => void;
  stopFocus: () => void;
  say: (text: string) => void;
}

export const useUI = create<UIState>((set) => ({
  capture: null,
  editor: null,
  focusId: null,
  tour: false,
  openTour: () => set({ tour: true, editor: null, capture: null }),
  closeTour: () => set({ tour: false }),
  toast: null,
  openCapture: (preset) => set({ capture: { preset } }),
  closeCapture: () => set({ capture: null }),
  openEditor: (arg) => set({ editor: arg, capture: null }),
  closeEditor: () => set({ editor: null }),
  startFocus: (id) => {
    set({ focusId: id });
    window.location.hash = `#/focus/${encodeURIComponent(id)}`;
  },
  stopFocus: () => set({ focusId: null }),
  say: (text) => set({ toast: { text, at: Date.now() } }),
}));

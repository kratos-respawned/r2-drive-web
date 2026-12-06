import { create } from "zustand";
import { persist } from "zustand/middleware";

export type ExplorerView = "icons" | "list";
export type SortField = "name" | "kind" | "size" | "modified";

type ExplorerState = {
  view: ExplorerView;
  sortField: SortField;
  showHidden: boolean;
  selectedIds: number[];
  previewId: number | null;
  infoId: number | null;
  setView: (view: ExplorerView) => void;
  setSortField: (sortField: SortField) => void;
  toggleHidden: () => void;
  setSelectedIds: (selectedIds: number[]) => void;
  setPreviewId: (previewId: number | null) => void;
  setInfoId: (infoId: number | null) => void;
};

export const useExplorerStore = create<ExplorerState>()(
  persist(
    (set) => ({
      view: "icons",
      sortField: "name",
      showHidden: false,
      selectedIds: [],
      previewId: null,
      infoId: null,
      setView: (view) => set({ view }),
      setSortField: (sortField) => set({ sortField }),
      toggleHidden: () => set((s) => ({ showHidden: !s.showHidden, selectedIds: [] })),
      setSelectedIds: (selectedIds) => set({ selectedIds }),
      setPreviewId: (previewId) => set({ previewId }),
      setInfoId: (infoId) => set({ infoId }),
    }),
    {
      name: "explorer-view",
      partialize: ({ view, sortField, showHidden }) => ({ view, sortField, showHidden }),
    },
  ),
);

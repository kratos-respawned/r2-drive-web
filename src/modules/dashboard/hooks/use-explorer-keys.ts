import type { FileObject } from "@/api/files/dto";
import { useEffect } from "react";
import { useExplorerStore } from "../store/explorer-store";

export const useExplorerKeys = (items: FileObject[]) => {
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const { selectedIds, previewId, infoId, setSelectedIds, setPreviewId, toggleHidden } =
        useExplorerStore.getState();
      const typing = event.target instanceof HTMLInputElement;
      if (typing || previewId !== null || infoId !== null) return;

      const command = event.metaKey || event.ctrlKey;
      if (command && event.shiftKey && (event.key === "." || event.key === ">")) {
        event.preventDefault();
        toggleHidden();
      } else if (command && event.key === "a") {
        event.preventDefault();
        setSelectedIds(items.map((item) => item.id));
      } else if (event.key === "Escape") {
        setSelectedIds([]);
      } else if (event.key === " " && selectedIds.length > 0) {
        event.preventDefault();
        const selected = items.find((item) => item.id === selectedIds.at(-1));
        if (selected && selected.contentType !== "folder") setPreviewId(selected.id);
      } else if (event.key.startsWith("Arrow")) {
        const step = event.key === "ArrowRight" || event.key === "ArrowDown" ? 1 : -1;
        const current = items.findIndex((item) => item.id === selectedIds.at(-1));
        const next = items[current === -1 ? 0 : current + step];
        if (next) {
          event.preventDefault();
          setSelectedIds([next.id]);
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [items]);
};

import { EmptyFolder } from "@/modules/dashboard/empty-folder";
import { FileInfo } from "@/modules/dashboard/file-info";
import { listColumns } from "@/modules/dashboard/file-row";
import { FileView } from "@/modules/dashboard/files";
import { useExplorerKeys } from "@/modules/dashboard/hooks/use-explorer-keys";
import { useFolderItems } from "@/modules/dashboard/hooks/use-folder-items";
import { useFolderStructure } from "@/modules/dashboard/hooks/use-folder-structure";
import { PreviewDialog } from "@/modules/dashboard/preview-dialog";
import { useExplorerStore, type SortField } from "@/modules/dashboard/store/explorer-store";
import { useUploadStore } from "@/modules/dashboard/store/upload-store";
import { UploadingFile } from "@/modules/dashboard/uploading-file";
import { sortLabels } from "@/modules/dashboard/view-options";
import { createFileRoute } from "@tanstack/react-router";
import { useEffect, type MouseEvent } from "react";

export const Route = createFileRoute("/dashboard/$")({
  component: RouteComponent,
});

const ListHeader = () => {
  const sortField = useExplorerStore((s) => s.sortField);
  const setSortField = useExplorerStore((s) => s.setSortField);
  return (
    <div className={`${listColumns} py-1.5 border-b border-black dark:border-white`}>
      {Object.entries(sortLabels).map(([field, label]) => (
        <button
          key={field}
          onClick={() => setSortField(field as SortField)}
          className={`text-left text-[10px] uppercase tracking-wide cursor-pointer ${
            field === sortField ? "font-bold" : "text-gray-500"
          }`}
        >
          {label}
        </button>
      ))}
    </div>
  );
};

function RouteComponent() {
  const folderStructure = useFolderStructure();
  const { items, isPending } = useFolderItems();
  const view = useExplorerStore((s) => s.view);
  const selectedIds = useExplorerStore((s) => s.selectedIds);
  const setSelectedIds = useExplorerStore((s) => s.setSelectedIds);
  const previewId = useExplorerStore((s) => s.previewId);
  const setPreviewId = useExplorerStore((s) => s.setPreviewId);
  const infoId = useExplorerStore((s) => s.infoId);
  const setInfoId = useExplorerStore((s) => s.setInfoId);
  const uploads = useUploadStore((s) => s.uploads);
  const entries = Object.entries(uploads);
  useExplorerKeys(items);

  useEffect(() => setSelectedIds([]), [folderStructure, setSelectedIds]);

  const selectFromClick = (event: MouseEvent) => {
    const target = (event.target as HTMLElement).closest<HTMLElement>("[data-file-id]");
    if (!target) return setSelectedIds([]);
    const id = Number(target.dataset.fileId);
    if (event.metaKey || event.ctrlKey) {
      return setSelectedIds(
        selectedIds.includes(id)
          ? selectedIds.filter((selectedId) => selectedId !== id)
          : [...selectedIds, id],
      );
    }
    const anchor = items.findIndex((item) => item.id === selectedIds.at(-1));
    if (event.shiftKey && anchor !== -1) {
      const clicked = items.findIndex((item) => item.id === id);
      const range = items.slice(Math.min(anchor, clicked), Math.max(anchor, clicked) + 1);
      return setSelectedIds(range.map((item) => item.id));
    }
    setSelectedIds([id]);
  };

  if (isPending) return <div></div>;
  if (items.length === 0) {
    return <EmptyFolder />;
  }

  const previewable = items.filter((item) => item.contentType !== "folder");
  const fileViews = items.map((file) => <FileView file={file} key={file.id} />);
  const uploadViews = entries.map(([id, actor]) => <UploadingFile key={id} actor={actor} />);

  return (
    <>
      <div onClick={selectFromClick} className="min-h-full">
        {view === "list" ? (
          <div className="px-6 py-2">
            <ListHeader />
            {fileViews}
            <div className="flex flex-wrap gap-4 pt-4">{uploadViews}</div>
          </div>
        ) : (
          <div className="flex flex-wrap gap-4 px-6 py-2">
            {fileViews}
            {uploadViews}
          </div>
        )}
      </div>
      {previewId !== null && (
        <PreviewDialog
          items={previewable.map((file) => ({
            fileId: file.id,
            name: file.name,
            contentType: file.contentType,
            thumbnail: file.thumbnail,
            key: file.key,
            enc: file.enc,
            sizeInKB: file.size,
          }))}
          index={previewable.findIndex((file) => file.id === previewId)}
          onIndexChange={(index) => setPreviewId(previewable[index].id)}
          onClose={() => setPreviewId(null)}
        />
      )}
      <FileInfo file={items.find((file) => file.id === infoId)} onClose={() => setInfoId(null)} />
    </>
  );
}

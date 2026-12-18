import { Button } from "@/components/ui/button";
import { GridProgress } from "@/components/ui/grid-progress";
import { cn } from "@/lib/utils";
import { RiCloseLine, RiRestartLine } from "@remixicon/react";
import { FileIconFromFileType, getFileSize, getFileSizeInKB, getFileType } from "./fs-utils";
import { useUploadItemActor } from "./hooks/use-upload-item-actor";
import { useUploadStore, type UploadActorRef } from "./store/upload-store";

const uploadColumns =
  "grid grid-cols-[minmax(0,1fr)_72px_minmax(0,280px)_56px] items-center gap-4 px-2";
const columnLabel = "text-[10px] uppercase tracking-wide text-gray-500";

export const UploadsTable = () => {
  const uploads = useUploadStore((s) => s.uploads);
  const entries = Object.entries(uploads);
  if (entries.length === 0) {
    return (
      <p className="px-6 py-16 text-center text-sm text-muted-foreground">
        Nothing here yet. Files you upload from Drive show up on this page.
      </p>
    );
  }
  return (
    <div className="px-6 py-2">
      <div className={cn(uploadColumns, "py-1.5 border-b border-black dark:border-white")}>
        <span className={cn(columnLabel, "font-bold text-foreground")}>Name</span>
        <span className={columnLabel}>Size</span>
        <span className={columnLabel}>Progress</span>
      </div>
      {entries.map(([id, actor]) => (
        <UploadRow key={id} actor={actor} />
      ))}
    </div>
  );
};

const UploadRow = ({ actor }: { actor: UploadActorRef }) => {
  const upload = useUploadItemActor(actor);
  return (
    <div
      className={cn(
        uploadColumns,
        "min-h-10 py-1.5 border-b border-gray-100 dark:border-gray-800 hover:bg-orange-50 dark:hover:bg-zinc-800",
      )}
    >
      <div className="flex items-center gap-2 min-w-0">
        <FileIconFromFileType
          fileType={getFileType(upload.contentType)}
          className="drop-shadow-md size-5 shrink-0"
        />
        <span className="text-xs font-bold truncate">{upload.name}</span>
      </div>
      <span className={columnLabel}>{getFileSize(getFileSizeInKB(upload.size))}</span>
      <UploadProgress upload={upload} />
      <div className="flex justify-end gap-1">
        {upload.isError && (
          <Button
            variant="ghost"
            size="icon-xs"
            aria-label={`Retry ${upload.name}`}
            title="Retry"
            onClick={() => upload.send({ type: "RETRY" })}
          >
            <RiRestartLine />
          </Button>
        )}
        {upload.isUploading && (
          <Button
            variant="ghost"
            size="icon-xs"
            aria-label={`Cancel ${upload.name}`}
            title="Cancel"
            onClick={() => upload.send({ type: "CANCEL" })}
          >
            <RiCloseLine />
          </Button>
        )}
        {(upload.isError || upload.isSuccess) && (
          <Button
            variant="ghost"
            size="icon-xs"
            aria-label={`Remove ${upload.name} from this list`}
            title="Remove from list"
            onClick={upload.deleteFile}
          >
            <RiCloseLine />
          </Button>
        )}
      </div>
    </div>
  );
};

const UploadProgress = ({ upload }: { upload: ReturnType<typeof useUploadItemActor> }) => {
  if (upload.isUploading) {
    return (
      <div className="flex items-center gap-2">
        <GridProgress progress={upload.progress} count={20} />
        <span className="text-[10px] w-8 text-right">{upload.progress}%</span>
      </div>
    );
  }
  if (upload.isSuccess) return <span className="text-xs text-green-600">Uploaded</span>;
  if (upload.isError) {
    return (
      <span className="text-xs text-destructive truncate" title={upload.error}>
        {upload.error}
      </span>
    );
  }
  return <span className="text-xs text-muted-foreground">Waiting</span>;
};

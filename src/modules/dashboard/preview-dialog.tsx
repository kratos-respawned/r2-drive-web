import { FilesAPI } from "@/api/files/api";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Spinner } from "@/components/ui/spinner";
import { getThumbnailUrl } from "@/lib/generate-thumb";
import { RiArrowLeftSLine, RiArrowRightSLine, RiDownloadLine } from "@remixicon/react";
import { useQuery } from "@tanstack/react-query";
import { useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from "react";
import { downloadFileFromFileId, FileIconFromFileType, getFileType } from "./fs-utils";

const MAX_TEXT_PREVIEW_KB = 1024;

export type PreviewItem = {
  fileId: number;
  name: string;
  contentType: string;
  thumbnail: string | null;
  sizeInKB?: number;
};

const isTextFile = ({ contentType, sizeInKB = 0 }: PreviewItem) =>
  (contentType.startsWith("text/") || contentType === "application/json") &&
  sizeInKB < MAX_TEXT_PREVIEW_KB;

const TextPreview = ({ url }: { url: string }) => {
  const { data } = useQuery({
    queryKey: ["file-text", url],
    queryFn: () => fetch(url).then((response) => response.text()),
  });
  return <pre className="w-full h-full overflow-auto p-4 text-xs whitespace-pre-wrap">{data}</pre>;
};

const PreviewBody = ({
  item,
  videoRef,
}: {
  item: PreviewItem;
  videoRef: RefObject<HTMLVideoElement | null>;
}) => {
  const [failed, setFailed] = useState(false);
  const { data: url } = useQuery({
    queryKey: ["file-url", item.fileId],
    queryFn: () => FilesAPI.getFileUrl(item.fileId).then((file) => file.url),
    staleTime: 5 * 60 * 1000,
  });
  const type = getFileType(item.contentType);
  const stillImage = item.thumbnail && (
    <img
      src={getThumbnailUrl(item.thumbnail)}
      alt={item.name}
      className="max-w-full max-h-full object-contain"
    />
  );

  if (!url) return <Spinner />;
  if (failed && stillImage) return stillImage;
  if (!failed && type === "image") {
    return (
      <img
        src={url}
        alt={item.name}
        onError={() => setFailed(true)}
        className="max-w-full max-h-full object-contain"
      />
    );
  }
  if (!failed && type === "video") {
    return (
      <video
        ref={videoRef}
        src={url}
        controls
        autoPlay
        onError={() => setFailed(true)}
        className="max-w-full max-h-full"
      />
    );
  }
  if (!failed && type === "audio") return <audio src={url} controls autoPlay />;
  if (item.contentType === "application/pdf") {
    return <iframe src={url} title={item.name} className="w-full h-full" />;
  }
  if (isTextFile(item)) return <TextPreview url={url} />;
  return (
    <div className="flex flex-col items-center gap-3">
      <FileIconFromFileType fileType={type} className="size-20" />
      <p className="text-[10px] text-gray-500 uppercase tracking-wide">No preview available</p>
    </div>
  );
};

export const PreviewDialog = <Item extends PreviewItem>({
  items,
  index,
  onIndexChange,
  onClose,
  sidebar,
}: {
  items: Item[];
  index: number;
  onIndexChange: (index: number) => void;
  onClose: () => void;
  sidebar?: (item: Item, seek: (seconds: number) => void) => ReactNode;
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const item = items[index];
  if (!item) return null;

  const hasPrevious = index > 0;
  const hasNext = index < items.length - 1;

  const seek = (seconds: number) => {
    if (!videoRef.current) return;
    videoRef.current.currentTime = seconds;
    videoRef.current.play();
  };

  const handleKeyDown = (event: KeyboardEvent) => {
    if (event.key === "ArrowLeft" && hasPrevious) onIndexChange(index - 1);
    if (event.key === "ArrowRight" && hasNext) onIndexChange(index + 1);
    if (event.key === " " && !(event.target instanceof HTMLVideoElement)) {
      event.preventDefault();
      onClose();
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        onKeyDown={handleKeyDown}
        className="sm:max-w-[min(1200px,calc(100%-2rem))] h-[85svh] grid-rows-[auto_minmax(0,1fr)] gap-0 p-0 border border-black dark:border-white ring-0 shadow-[6px_6px_0px_0px_rgba(0,0,0,1)] dark:shadow-[6px_6px_0px_0px_rgba(255,255,255,1)]"
      >
        <div className="flex items-center gap-2 pl-2 pr-11 py-2 border-b">
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Previous"
            disabled={!hasPrevious}
            onClick={() => onIndexChange(index - 1)}
          >
            <RiArrowLeftSLine />
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Next"
            disabled={!hasNext}
            onClick={() => onIndexChange(index + 1)}
          >
            <RiArrowRightSLine />
          </Button>
          <DialogTitle className="text-xs font-bold truncate grow">{item.name}</DialogTitle>
          <DialogDescription className="text-[10px] text-gray-500 uppercase tracking-wide shrink-0">
            {index + 1} of {items.length}
          </DialogDescription>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Download"
            onClick={() => downloadFileFromFileId(item.fileId, item.name)}
          >
            <RiDownloadLine />
          </Button>
        </div>
        <div className="flex flex-col md:flex-row min-h-0">
          <div className="grow min-w-0 min-h-0 flex items-center justify-center bg-gray-50 dark:bg-zinc-900">
            <PreviewBody key={item.fileId} item={item} videoRef={videoRef} />
          </div>
          {sidebar && (
            <aside className="md:w-64 shrink-0 max-h-[40%] md:max-h-none overflow-y-auto border-t md:border-t-0 md:border-l p-4">
              {sidebar(item, seek)}
            </aside>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
};

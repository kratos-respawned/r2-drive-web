import { FilesAPI } from "@/api/files/api";
import { fetchFromStorage } from "@/api/files/storage";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Spinner } from "@/components/ui/spinner";
import { decryptBlob } from "@/lib/e2e/crypto";
import { currentKey } from "@/lib/e2e/key-store";
import { PREVIEW_QUERY } from "@/lib/query";
import { checkServerUrl } from "@/lib/utils";
import { RiArrowLeftSLine, RiArrowRightSLine, RiDownloadLine } from "@remixicon/react";
import { useQuery } from "@tanstack/react-query";
import { useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from "react";
import {
  downloadFileFromFileId,
  FileIconFromFileType,
  getFileType,
  INLINE_TYPES,
} from "./fs-utils";
import { useThumbnailSrc } from "./hooks/use-thumbnail-src";

const MAX_TEXT_PREVIEW_KB = 1024;
const MAX_DECRYPTED_PREVIEW_BYTES = 100 * 1024 * 1024;

export type PreviewItem = {
  fileId: number;
  name: string;
  contentType: string;
  thumbnail: string | null;
  key: string | null;
  enc: 0 | 1;
  sizeInKB?: number;
};

type PreviewSource = { url?: string; text?: string; tooLarge?: boolean };

const isTextFile = ({ contentType, sizeInKB = 0 }: PreviewItem) =>
  (contentType.startsWith("text/") || contentType === "application/json") &&
  sizeInKB < MAX_TEXT_PREVIEW_KB;

const canPreview = (item: PreviewItem) =>
  item.enc === 0 || INLINE_TYPES.has(item.contentType) || isTextFile(item);

const loadPreview = async (item: PreviewItem): Promise<PreviewSource> => {
  const file = await FilesAPI.getFileUrl(item.fileId);
  if (!file.enc) {
    const url = checkServerUrl(file.url);
    if (!isTextFile(item)) return { url };
    return { text: await (await fetchFromStorage(url)).text() };
  }
  if (!file.key) throw new Error("File has no storage key");
  const response = await fetchFromStorage(file.url);
  if (Number(response.headers.get("content-length")) > MAX_DECRYPTED_PREVIEW_BYTES) {
    await response.body?.cancel();
    return { tooLarge: true };
  }
  const blob = await decryptBlob(currentKey(), file.key, await response.blob(), item.contentType);
  if (isTextFile(item)) return { text: await blob.text() };
  return { url: URL.createObjectURL(blob) };
};

const NoPreview = ({ item, message }: { item: PreviewItem; message: string }) => (
  <div className="flex flex-col items-center gap-3">
    <FileIconFromFileType fileType={getFileType(item.contentType)} className="size-20" />
    <p className="text-[10px] text-gray-500 uppercase tracking-wide">{message}</p>
  </div>
);

const PreviewBody = ({
  item,
  videoRef,
}: {
  item: PreviewItem;
  videoRef: RefObject<HTMLVideoElement | null>;
}) => {
  const [failed, setFailed] = useState(false);
  const stillImageSrc = useThumbnailSrc(item);
  const showable = canPreview(item);
  const { data: source, isError } = useQuery({
    queryKey: [PREVIEW_QUERY, item.fileId],
    queryFn: () => loadPreview(item),
    enabled: showable,
    gcTime: 0,
  });
  const type = getFileType(item.contentType);
  const stillImage = stillImageSrc && (
    <img src={stillImageSrc} alt={item.name} className="max-w-full max-h-full object-contain" />
  );

  if (!showable) return stillImage || <NoPreview item={item} message="No preview available" />;
  if (isError) return stillImage || <NoPreview item={item} message="Could not load a preview" />;
  if (!source) return <Spinner />;
  if (source.tooLarge) {
    return <NoPreview item={item} message="Too large to preview here, download it to view" />;
  }
  if (source.text !== undefined) {
    return (
      <pre className="w-full h-full overflow-auto p-4 text-xs whitespace-pre-wrap">
        {source.text}
      </pre>
    );
  }
  const url = source.url;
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
  return <NoPreview item={item} message="No preview available" />;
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
            onClick={() => downloadFileFromFileId({ id: item.fileId, name: item.name })}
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

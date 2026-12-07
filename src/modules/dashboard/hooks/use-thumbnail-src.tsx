import type { FileObject } from "@/api/files/dto";
import { getThumbnailUrl } from "@/lib/generate-thumb";
import { THUMBNAIL_QUERY } from "@/lib/query";
import { useQuery } from "@tanstack/react-query";
import { loadThumbnail } from "../fs-utils";

const MAX_PARALLEL_THUMBNAILS = 6;
const UNUSED_THUMBNAIL_LIFETIME = 30 * 60 * 1000;
let runningThumbnails = 0;
const waitingThumbnails: (() => void)[] = [];

const takeThumbnailSlot = () => {
  if (runningThumbnails < MAX_PARALLEL_THUMBNAILS) {
    runningThumbnails++;
    return Promise.resolve();
  }
  return new Promise<void>((resolve) => waitingThumbnails.push(resolve));
};

const releaseThumbnailSlot = () => {
  const next = waitingThumbnails.shift();
  if (next) next();
  else runningThumbnails--;
};

const loadThumbnailInTurn = async (key: string) => {
  await takeThumbnailSlot();
  try {
    return await loadThumbnail(key);
  } finally {
    releaseThumbnailSlot();
  }
};

export const useThumbnailSrc = ({
  enc,
  key,
  thumbnail,
}: Pick<FileObject, "enc" | "key" | "thumbnail">) => {
  const { data } = useQuery({
    queryKey: [THUMBNAIL_QUERY, key],
    queryFn: () => loadThumbnailInTurn(key!),
    enabled: enc === 1 && key !== null && thumbnail !== null,
    gcTime: UNUSED_THUMBNAIL_LIFETIME,
  });
  if (enc === 1) return data ?? undefined;
  return thumbnail ? getThumbnailUrl(thumbnail) : undefined;
};

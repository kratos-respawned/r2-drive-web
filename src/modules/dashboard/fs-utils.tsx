import { FilesAPI } from "@/api/files/api";
import { fetchDecrypted, readDriveFile } from "@/api/files/storage";
import { checkServerUrl, cn } from "@/lib/utils";
import {
  RiFile2Fill,
  RiFileTextFill,
  RiImage2Fill,
  RiMusic2Fill,
  RiVideoFill,
  type RemixiconComponentType,
} from "@remixicon/react";
import { isAxiosError, type AxiosProgressEvent } from "axios";
import { toast } from "sonner";

export const FileType = {
  IMAGE: "image",
  VIDEO: "video",
  AUDIO: "audio",
  DOCUMENT: "document",
  OTHER: "other",
  FOLDER: "folder",
} as const;
export type FileTypeEnum = (typeof FileType)[keyof typeof FileType];

export const getFileType = (contentType: string): FileTypeEnum => {
  if (contentType.startsWith("image/")) return FileType.IMAGE;
  if (contentType.startsWith("video/")) return FileType.VIDEO;
  if (contentType.startsWith("audio/")) return FileType.AUDIO;
  if (contentType.startsWith("application/")) return FileType.DOCUMENT;
  if (contentType === "folder") return FileType.FOLDER;
  return FileType.OTHER;
};
const getFileUrlFromFileKey = async (fileId: number) => {
  const fileUrl = await FilesAPI.getFileUrl(fileId);
  return checkServerUrl(fileUrl.url);
};

const TYPES_BY_EXTENSION: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  gif: "image/gif",
  webp: "image/webp",
  avif: "image/avif",
  bmp: "image/bmp",
  heic: "image/heic",
  heif: "image/heif",
  svg: "image/svg+xml",
  mp4: "video/mp4",
  m4v: "video/mp4",
  webm: "video/webm",
  ogv: "video/ogg",
  mov: "video/quicktime",
  mkv: "video/x-matroska",
  mp3: "audio/mpeg",
  m4a: "audio/mp4",
  aac: "audio/aac",
  wav: "audio/wav",
  ogg: "audio/ogg",
  oga: "audio/ogg",
  opus: "audio/ogg",
  flac: "audio/flac",
  pdf: "application/pdf",
  txt: "text/plain; charset=utf-8",
  md: "text/markdown",
  csv: "text/csv",
  html: "text/html",
  htm: "text/html",
  json: "application/json",
  zip: "application/zip",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xls: "application/vnd.ms-excel",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ppt: "application/vnd.ms-powerpoint",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
};

// a decrypted blob URL runs in this origin, which holds the key, so only types the browser cannot run as a page open inline
export const INLINE_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/gif",
  "image/webp",
  "image/avif",
  "image/bmp",
  "video/mp4",
  "video/webm",
  "video/ogg",
  "video/quicktime",
  "audio/mpeg",
  "audio/mp4",
  "audio/aac",
  "audio/wav",
  "audio/ogg",
  "audio/flac",
  "application/pdf",
  "text/plain; charset=utf-8",
]);

export const contentTypeFromName = (name: string) => {
  const dot = name.lastIndexOf(".");
  const extension = dot > 0 ? name.slice(dot + 1).toLowerCase() : "";
  return TYPES_BY_EXTENSION[extension] ?? "application/octet-stream";
};

export const loadThumbnail = async (objectKey: string) => {
  const thumbnail = await FilesAPI.getThumbnailUrl(objectKey).catch((error) => {
    if (isAxiosError(error) && error.response?.status === 404) return null;
    throw error;
  });
  if (!thumbnail) return null;
  return URL.createObjectURL(await fetchDecrypted(thumbnail.url, `thumb/${objectKey}`, ""));
};

const saveBlob = (blob: Blob, filename: string) => {
  const objectUrl = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = objectUrl;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(objectUrl);
};

const showInTab = (tab: Window, blob: Blob) => {
  const objectUrl = URL.createObjectURL(blob);
  tab.location.href = objectUrl;
  const watch = setInterval(() => {
    if (!tab.closed) return;
    clearInterval(watch);
    URL.revokeObjectURL(objectUrl);
  }, 10_000);
};

type DriveFile = { id: number; name: string; enc: 0 | 1 };

export const cardClassName =
  "w-[164px] h-[173px] relative aspect-square border border-black dark:border-white p-4 flex flex-col justify-between bg-white dark:bg-zinc-900 hover:bg-orange-50 dark:hover:bg-zinc-800 transition-all cursor-pointer hover:shadow-[6px_6px_0px_0px_rgba(0,0,0,1)] dark:hover:shadow-[6px_6px_0px_0px_rgba(255,255,255,1)] hover:-translate-y-1 in-data-[state=open]:bg-orange-50 dark:in-data-[state=open]:bg-zinc-800 in-data-[state=open]:shadow-[6px_6px_0px_0px_rgba(0,0,0,1)] dark:in-data-[state=open]:shadow-[6px_6px_0px_0px_rgba(255,255,255,1)] in-data-[state=open]:-translate-y-1";
export const selectedCardClassName =
  "bg-orange-50 dark:bg-zinc-800 shadow-[6px_6px_0px_0px_rgba(0,0,0,1)] dark:shadow-[6px_6px_0px_0px_rgba(255,255,255,1)] -translate-y-1";

export const isHiddenName = (name: string) => name.startsWith(".");
export const isInHiddenFolder = (path: string) => path.split("/").some(isHiddenName);

export const formatDate = (date: Date | string | number) =>
  new Date(date).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });

export const FileIconFromFileType = ({
  fileType,
  className,
  ...props
}: {
  fileType: FileTypeEnum;
  className: string;
  props?: React.ComponentProps<RemixiconComponentType>;
}) => {
  switch (fileType) {
    case FileType.IMAGE:
      return <RiImage2Fill className={cn(className)} {...props} />;
    case FileType.VIDEO:
      return <RiVideoFill className={cn(className)} {...props} />;
    case FileType.AUDIO:
      return <RiMusic2Fill className={cn(className)} {...props} />;
    case FileType.DOCUMENT:
      return <RiFileTextFill className={cn(className)} {...props} />;
    case FileType.OTHER:
      return <RiFile2Fill className={cn(className)} {...props} />;
    default:
      return <></>;
  }
};

const openDecryptedInNewTab = async ({ id, name }: DriveFile) => {
  if (!INLINE_TYPES.has(contentTypeFromName(name))) return downloadFileFromFileId({ id, name });
  // open the tab while the click still counts as a user action, so pop-up blockers allow it
  const tab = window.open("", "_blank");
  if (tab) tab.opener = null;
  try {
    const blob = await readDriveFile(id, contentTypeFromName(name));
    if (tab) showInTab(tab, blob);
    else saveBlob(blob, name);
  } catch {
    tab?.close();
    toast.error(`Could not open ${name}`);
  }
};

export const downloadFileFromFileId = async ({ id, name }: { id: number; name: string }) => {
  try {
    saveBlob(await readDriveFile(id, contentTypeFromName(name)), name);
  } catch {
    toast.error(`Could not download ${name}`);
  }
};

export const openFileInNewTabFromFileId = async (file: DriveFile) => {
  if (file.enc) return openDecryptedInNewTab(file);
  const fileUrl = await getFileUrlFromFileKey(file.id);
  window.open(fileUrl, "_blank", "noopener,noreferrer");
};

export const calculateUploadProgress = (progress: AxiosProgressEvent) => {
  return Math.round((progress.loaded / (progress.total ?? 1)) * 100);
};

export const getFileSize = (sizeInKB: number) => {
  const size = sizeInKB * 1024;
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(2)} KB`;
  if (size < 1024 * 1024 * 1024) return `${(size / 1024 / 1024).toFixed(2)} MB`;
  return `${(size / 1024 / 1024 / 1024).toFixed(2)} GB`;
};

export const getFileSizeInKB = (sizeInKB: number) => {
  return sizeInKB / 1024;
};

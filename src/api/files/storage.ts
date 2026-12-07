import { decryptBlob } from "@/lib/e2e/crypto";
import { currentKey } from "@/lib/e2e/key-store";
import { readBody } from "@/lib/read-body";
import { checkServerUrl } from "@/lib/utils";
import { FilesAPI } from "./api";
import type { FileObject } from "./dto";

const UNTRUSTED_TYPE = "application/octet-stream";

type StoredFile = Pick<FileObject, "id" | "key" | "enc">;

const fetchFromStorage = async (url: string) => {
  const response = await fetch(checkServerUrl(url));
  if (!response.ok) throw new Error(`Download failed with status ${response.status}`);
  return response;
};

export const fetchDecrypted = async (
  url: string,
  objectKey: string,
  type: string,
  maxBytes?: number,
) => {
  const sealed = await readBody(await fetchFromStorage(url), UNTRUSTED_TYPE, maxBytes);
  return decryptBlob(currentKey(), objectKey, sealed, type);
};

export const readDriveFile = async (file: StoredFile, type: string, maxBytes?: number) => {
  const stored = await FilesAPI.getFileUrl(file.id);
  if (stored.enc !== file.enc || (file.enc && stored.key !== file.key)) {
    throw new Error("The server changed how this file is stored, so it was not opened");
  }
  if (!file.enc) return readBody(await fetchFromStorage(stored.url), UNTRUSTED_TYPE, maxBytes);
  if (!file.key) throw new Error("File has no storage key");
  return fetchDecrypted(stored.url, file.key, type, maxBytes);
};

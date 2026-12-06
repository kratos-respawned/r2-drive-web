import { decryptBlob } from "@/lib/e2e/crypto";
import { currentKey } from "@/lib/e2e/key-store";
import { checkServerUrl } from "@/lib/utils";
import { FilesAPI } from "./api";

export const fetchFromStorage = async (url: string) => {
  const response = await fetch(checkServerUrl(url));
  if (!response.ok) throw new Error(`Download failed with status ${response.status}`);
  return response;
};

export const fetchDecrypted = async (url: string, objectKey: string, type: string) => {
  const response = await fetchFromStorage(url);
  return decryptBlob(currentKey(), objectKey, await response.blob(), type);
};

export const readDriveFile = async (fileId: number, type = "") => {
  const { url, key, enc } = await FilesAPI.getFileUrl(fileId);
  if (!enc) return (await fetchFromStorage(url)).blob();
  if (!key) throw new Error("File has no storage key");
  return fetchDecrypted(url, key, type);
};

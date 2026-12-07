/**
 * Files API Contract for Frontend
 *
 * This file provides a type-safe API client for interacting with the R2 Drive API.
 * All methods are static and can be used directly without instantiation.
 *
 * Usage:
 * ```ts
 * import { setBaseUrl } from './api/client';
 * import { FilesAPI } from './api/files/api';
 *
 * setBaseUrl('https://your-worker.workers.dev');
 * const files = await FilesAPI.listFiles('/path/to/folder');
 * const uploadUrl = await FilesAPI.getUploadUrl({ name: 'file.pdf', contentType: 'application/pdf', size: 1024 });
 * ```
 */

import type { AxiosProgressEvent } from "axios";
import apiClient from "../../lib/axios";
import {
  createEncryptor,
  encryptBlob,
  encryptedSize,
  encryptName,
  type DriveKey,
} from "../../lib/e2e/crypto";
import { checkServerUrl } from "../../lib/utils";
import type {
  CreateFileRequest,
  CreateFolderRequest,
  FileObject,
  GetFileUrlResponse,
  GetUploadUrlRequest,
  GetUploadUrlResponse,
  ListFilesResponse,
  StartMultipartResponse,
  SuccessResponse,
  UpdateFileRequest,
  UploadedPart,
} from "./dto";

export type UploadProgressCallback = (progress: AxiosProgressEvent) => void;

const ENCRYPTED_CONTENT_TYPE = "application/octet-stream";
type Encryptor = Awaited<ReturnType<typeof createEncryptor>>;

const MULTIPART_THRESHOLD = 100 * 1024 * 1024;
const MIN_PART_SIZE = 16 * 1024 * 1024;
const MAX_PARTS = 10_000;
const PARALLEL_PARTS = 4;
const PART_ATTEMPTS = 3;

const partLayout = (size: number) => {
  const partSize = Math.max(MIN_PART_SIZE, Math.ceil(size / MAX_PARTS));
  return { partSize, partCount: Math.ceil(size / partSize) };
};

export class FilesAPI {
  /**
   * List files and folders in a directory
   * @param path - The directory path (empty string for root)
   * @param showHidden - Include dot-prefixed files and folders
   * @returns Promise resolving to the list of files and folder info
   */
  public static listFiles = {
    key: (path: string) => ["list-files", path],
    fn: async (path: string, showHidden = false): Promise<ListFilesResponse> => {
      const response = await apiClient.get<ListFilesResponse>("/api/files", {
        params: { ...(path && { path }), ...(showHidden && { includeHidden: 1 }) },
      });
      return response.data;
    },
  };

  /**
   * Get a presigned URL for uploading a file to R2
   * @param request - Upload URL request parameters
   * @param signal - Optional abort signal
   * @returns Promise resolving to the presigned URL and key
   */
  static async getUploadUrl(
    request: GetUploadUrlRequest,
    signal?: AbortSignal,
  ): Promise<GetUploadUrlResponse> {
    const response = await apiClient.post<GetUploadUrlResponse>(
      "/api/files/upload-url",
      {
        name: request.name,
        contentType: request.contentType,
        size: request.size,
        parentPath: request.parentPath ?? "",
        thumbnail: request.thumbnail,
      },
      signal ? { signal: signal } : undefined,
    );
    return response.data;
  }

  /**
   * Upload a file to R2 using the presigned URL
   * @param uploadUrl - The presigned URL from getUploadUrl
   * @param file - The File or Blob to upload
   * @param onUploadProgress - Optional callback for upload progress
   * @param signal - Optional abort signal
   * @returns Promise resolving when upload is complete
   */
  static async uploadFile(
    uploadUrl: string,
    file: Blob,
    onUploadProgress?: UploadProgressCallback,
    signal?: AbortSignal,
  ): Promise<void> {
    await apiClient.put(checkServerUrl(uploadUrl), file, {
      headers: {
        "Content-Type": file.type,
      },
      withCredentials: false,
      onUploadProgress,
      ...(signal ? { signal: signal } : undefined),
    });
  }

  /**
   * Create a file record in the database after successful upload
   * @param request - File creation request parameters
   * @returns Promise resolving to the created file object
   */
  static async createFile(request: CreateFileRequest, signal?: AbortSignal): Promise<FileObject> {
    const response = await apiClient.post<FileObject>(
      "/api/files",
      {
        key: request.key,
        name: request.name,
        contentType: request.contentType,
        size: request.size,
        parentPath: request.parentPath ?? "",
        enc: request.enc,
      },
      signal ? { signal: signal } : undefined,
    );
    return response.data;
  }

  /**
   * Complete encrypted upload flow: get URL, encrypt, upload to R2, create record
   * @param driveKey - The unlocked drive key
   * @param file - The File object to upload
   * @param parentPath - Optional parent directory path (already encrypted)
   * @param thumbnail - Optional plaintext thumbnail
   * @param onUploadProgress - Optional callback for upload progress
   * @returns Promise resolving to the created file object
   */
  static async uploadFileComplete(
    driveKey: DriveKey,
    file: File,
    parentPath?: string,
    thumbnail?: File | null,
    onUploadProgress?: UploadProgressCallback,
    signal?: AbortSignal,
  ): Promise<FileObject> {
    if (file.size > MULTIPART_THRESHOLD) {
      return this.uploadLargeFile(driveKey, file, parentPath, thumbnail, onUploadProgress, signal);
    }
    const name = await encryptName(driveKey, file.name);
    const { url, key, thumbnailUrl } = await this.getUploadUrl(
      {
        name,
        contentType: ENCRYPTED_CONTENT_TYPE,
        size: encryptedSize(file.size),
        parentPath,
        thumbnail: thumbnail
          ? { size: encryptedSize(thumbnail.size), contentType: ENCRYPTED_CONTENT_TYPE }
          : null,
      },
      signal,
    );
    if (thumbnailUrl && thumbnail) {
      const sealedThumbnail = await encryptBlob(driveKey, `thumb/${key}`, thumbnail, signal);
      await this.uploadFile(thumbnailUrl, sealedThumbnail, undefined, signal);
    }
    const sealedFile = await encryptBlob(driveKey, key, file, signal);
    await this.uploadFile(url, sealedFile, onUploadProgress, signal);
    return this.createFile(
      {
        key,
        name,
        contentType: ENCRYPTED_CONTENT_TYPE,
        size: sealedFile.size,
        parentPath,
        enc: 1,
      },
      signal,
    );
  }

  private static async uploadLargeFile(
    driveKey: DriveKey,
    file: File,
    parentPath?: string,
    thumbnail?: File | null,
    onUploadProgress?: UploadProgressCallback,
    signal?: AbortSignal,
  ): Promise<FileObject> {
    const name = await encryptName(driveKey, file.name);
    const { data: upload } = await apiClient.post<StartMultipartResponse>(
      "/api/files/multipart",
      {
        name,
        contentType: ENCRYPTED_CONTENT_TYPE,
        size: encryptedSize(file.size),
        parentPath: parentPath ?? "",
        thumbnail: thumbnail
          ? { size: encryptedSize(thumbnail.size), contentType: ENCRYPTED_CONTENT_TYPE }
          : null,
      },
      { signal },
    );
    try {
      if (upload.thumbnailUrl && thumbnail) {
        const sealedThumbnail = await encryptBlob(
          driveKey,
          `thumb/${upload.key}`,
          thumbnail,
          signal,
        );
        await this.uploadFile(upload.thumbnailUrl, sealedThumbnail, undefined, signal);
      }
      const encryptor = await createEncryptor(driveKey, upload.key, file);
      const parts = await this.uploadParts(encryptor, upload, onUploadProgress, signal);
      await apiClient.post(`/api/files/multipart/${upload.key}/complete`, { parts }, { signal });
      return await this.createFile(
        {
          key: upload.key,
          name,
          contentType: ENCRYPTED_CONTENT_TYPE,
          size: encryptor.size,
          parentPath,
          enc: 1,
        },
        signal,
      );
    } catch (error) {
      await apiClient.delete(`/api/files/upload-url/${upload.key}`).catch(() => undefined);
      throw error;
    }
  }

  private static async uploadParts(
    encryptor: Encryptor,
    upload: StartMultipartResponse,
    onUploadProgress?: UploadProgressCallback,
    signal?: AbortSignal,
  ): Promise<UploadedPart[]> {
    const { partSize, partCount } = partLayout(encryptor.size);
    if (upload.partSize !== partSize || upload.partCount !== partCount) {
      throw new Error("The server asked for an unexpected part layout");
    }
    const stopParts = new AbortController();
    const partSignal = signal ? AbortSignal.any([signal, stopParts.signal]) : stopParts.signal;
    const parts: UploadedPart[] = [];
    const sentBytes = new Map<number, number>();
    for (let firstPart = 1; firstPart <= partCount; firstPart += PARALLEL_PARTS) {
      const lastPart = Math.min(firstPart + PARALLEL_PARTS - 1, partCount);
      const partNumbers = Array.from({ length: lastPart - firstPart + 1 }, (_, i) => firstPart + i);
      const { data } = await apiClient.post<{ urls: { partNumber: number; url: string }[] }>(
        `/api/files/multipart/${upload.key}/part-urls`,
        { partNumbers },
        { signal },
      );
      const urls = new Map(data.urls.map(({ partNumber, url }) => [partNumber, url]));
      if (data.urls.length !== partNumbers.length || partNumbers.some((n) => !urls.has(n))) {
        throw new Error("The server returned links for the wrong parts");
      }
      const uploaded = await Promise.all(
        partNumbers.map(async (partNumber) => {
          const start = (partNumber - 1) * partSize;
          const end = Math.min(start + partSize, encryptor.size);
          const etag = await this.uploadPart(
            urls.get(partNumber)!,
            await encryptor.slice(start, end, partSignal),
            (loaded) => {
              sentBytes.set(partNumber, loaded);
              const totalSent = [...sentBytes.values()].reduce((sum, bytes) => sum + bytes, 0);
              onUploadProgress?.({
                loaded: totalSent,
                total: encryptor.size,
              } as AxiosProgressEvent);
            },
            partSignal,
          );
          return { partNumber, etag };
        }),
      ).catch((error: unknown) => {
        stopParts.abort();
        throw error;
      });
      parts.push(...uploaded);
    }
    return parts;
  }

  private static async uploadPart(
    url: string,
    part: Blob,
    onSent: (loaded: number) => void,
    signal?: AbortSignal,
  ): Promise<string> {
    for (let attempt = 1; ; attempt++) {
      try {
        const response = await apiClient.put(checkServerUrl(url), part, {
          headers: { "Content-Type": "application/octet-stream" },
          withCredentials: false,
          onUploadProgress: ({ loaded }) => onSent(loaded),
          signal,
        });
        const etag = response.headers.etag as string | undefined;
        if (!etag) throw new Error("R2 hid the ETag header: add it to the bucket's CORS rules");
        return etag;
      } catch (error) {
        if (signal?.aborted || attempt === PART_ATTEMPTS) throw error;
        onSent(0);
      }
    }
  }

  /**
   * Delete a file or folder
   * @param id - The file/folder ID
   * @returns Promise resolving to success message
   */
  static async deleteFile(id: number): Promise<SuccessResponse> {
    const response = await apiClient.delete<SuccessResponse>(`/api/files/${id}`);
    return response.data;
  }

  /**
   * Update a file or folder (rename/move)
   * @param request - Update request parameters
   * @returns Promise resolving to success message
   */
  static async updateFile(request: UpdateFileRequest): Promise<SuccessResponse> {
    const response = await apiClient.put<SuccessResponse>(`/api/files/${request.id}`, {
      id: request.id,
      name: request.name,
      parentPath: request.parentPath,
    });
    return response.data;
  }

  /**
   *
   * @param id The file ID
   * @returns Promise resolving to the file URL
   */
  static async getFileUrl(id: number): Promise<GetFileUrlResponse> {
    const response = await apiClient.get<GetFileUrlResponse>(`/api/files/${id}`);
    return response.data;
  }

  /**
   * @param key The file's R2 key
   * @returns Promise resolving to a fresh presigned URL for the file's thumbnail
   */
  static async getThumbnailUrl(key: string): Promise<{ url: string }> {
    const response = await apiClient.get<{ url: string }>(
      `/api/files/${encodeURIComponent(key)}/thumbnail-url`,
    );
    return response.data;
  }

  /**
   * Create a new folder
   * @param request - Folder creation request parameters
   * @returns Promise resolving to the created folder object
   */
  static async createFolder(request: CreateFolderRequest): Promise<FileObject> {
    const response = await apiClient.post<FileObject>("/api/files/folder", {
      name: request.name,
      parentPath: request.parentPath,
    });
    return response.data;
  }
}

import { create } from "zustand";
import type { DriveKey } from "./crypto";

const DATABASE_NAME = "r2-drive-keys";
const STORE_NAME = "keys";

export const useDriveKey = create<{ userId: string | null; key: DriveKey | null }>(() => ({
  userId: null,
  key: null,
}));

export const unlockDrive = (userId: string, key: DriveKey) => useDriveKey.setState({ userId, key });

export const currentKey = () => {
  const { key } = useDriveKey.getState();
  if (!key) throw new Error("The drive is locked");
  return key;
};

const openDatabase = () =>
  new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DATABASE_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE_NAME);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

const inKeyStore = async <T>(
  mode: IDBTransactionMode,
  action: (store: IDBObjectStore) => IDBRequest<T>,
) => {
  const database = await openDatabase();
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = database.transaction(STORE_NAME, mode);
      const request = action(transaction.objectStore(STORE_NAME));
      transaction.oncomplete = () => resolve(request.result);
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error);
    });
  } finally {
    database.close();
  }
};

export const loadStoredKey = (userId: string) =>
  inKeyStore<DriveKey | undefined>("readonly", (store) => store.get(userId));

export const storeKey = (userId: string, key: DriveKey) =>
  inKeyStore("readwrite", (store) => store.put(key, userId));

export const lockDrive = async () => {
  useDriveKey.setState({ userId: null, key: null });
  await inKeyStore("readwrite", (store) => store.clear());
};

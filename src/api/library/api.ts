import { FilesAPI } from "@/api/files/api";
import type { FileObject } from "@/api/files/dto";
import { readDriveFile } from "@/api/files/storage";
import initSqlJs, { type Database } from "sql.js";
import wasmUrl from "sql.js/dist/sql-wasm.wasm?url";

const LIBRARIES_FOLDER = ".imageindex";
const MAX_MANIFEST_BYTES = 16 * 1024 * 1024;
const MAX_INDEX_BYTES = 256 * 1024 * 1024;

export type LibraryManifest = {
  libraryID: string;
  name: string;
  assetCount: number;
  generatedAt: number;
  indexDBHash: string;
  originals?: Record<string, { id: number; key: string | null }>;
};

export type RemoteLibrary = {
  manifest: LibraryManifest;
  indexFile: FileObject;
};

const sqlEngine = initSqlJs({ locateFile: () => wasmUrl });

const readLibrary = async (path: string): Promise<RemoteLibrary | null> => {
  const { items } = await FilesAPI.listFiles.fn(path);
  const manifestFile = items.find((item) => item.name === "manifest.json");
  const indexFile = items.find((item) => item.name === "index.db");
  if (!manifestFile || !indexFile) return null;
  if (!manifestFile.enc || !indexFile.enc) {
    throw new Error("This library is not encrypted. Sync this library again from its Mac.");
  }
  const manifest = await readDriveFile(manifestFile, "application/json", MAX_MANIFEST_BYTES);
  return { manifest: JSON.parse(await manifest.text()), indexFile };
};

export class LibraryAPI {
  public static listLibraries = {
    key: ["libraries"],
    fn: async (): Promise<RemoteLibrary[]> => {
      const { items } = await FilesAPI.listFiles.fn(LIBRARIES_FOLDER);
      const folders = items.filter((item) => item.contentType === "folder");
      const libraries = await Promise.all(folders.map((folder) => readLibrary(folder.path)));
      return libraries.filter((library) => library !== null);
    },
  };

  public static openDatabase = {
    key: (manifest: LibraryManifest) => ["library-db", manifest.libraryID, manifest.indexDBHash],
    fn: async (indexFile: FileObject): Promise<Database> => {
      const [SQL, index] = await Promise.all([
        sqlEngine,
        readDriveFile(indexFile, "application/vnd.sqlite3", MAX_INDEX_BYTES),
      ]);
      const bytes = new Uint8Array(await index.arrayBuffer());
      // The Mac app's snapshot keeps the WAL flag, which an in-memory database can't open.
      bytes[18] = 1;
      bytes[19] = 1;
      return new SQL.Database(bytes);
    },
  };
}

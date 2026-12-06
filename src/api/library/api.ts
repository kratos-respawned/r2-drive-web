import { FilesAPI } from "@/api/files/api";
import { readDriveFile } from "@/api/files/storage";
import initSqlJs, { type Database } from "sql.js";
import wasmUrl from "sql.js/dist/sql-wasm.wasm?url";

const LIBRARIES_FOLDER = ".imageindex";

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
  indexFileId: number;
  enc: 0 | 1;
};

const sqlEngine = initSqlJs({ locateFile: () => wasmUrl });

const readLibrary = async (path: string): Promise<RemoteLibrary | null> => {
  const { items } = await FilesAPI.listFiles.fn(path);
  const manifestFile = items.find((item) => item.name === "manifest.json");
  const indexFile = items.find((item) => item.name === "index.db");
  if (!manifestFile || !indexFile) return null;
  const manifest = await readDriveFile(manifestFile.id);
  return {
    manifest: JSON.parse(await manifest.text()),
    indexFileId: indexFile.id,
    enc: manifestFile.enc,
  };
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
    fn: async (indexFileId: number): Promise<Database> => {
      const [SQL, indexFile] = await Promise.all([sqlEngine, readDriveFile(indexFileId)]);
      const bytes = new Uint8Array(await indexFile.arrayBuffer());
      // The Mac app's snapshot keeps the WAL flag, which an in-memory database can't open.
      bytes[18] = 1;
      bytes[19] = 1;
      return new SQL.Database(bytes);
    },
  };
}

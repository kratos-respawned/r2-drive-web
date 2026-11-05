import type { Database, SqlValue } from "sql.js";

const MIN_FACES_FOR_PERSON = 3;
const MAX_LABELS = 12;

export const AssetKind = { PHOTO: 0, VIDEO: 1 } as const;

export type Asset = {
  id: number;
  file_name: string;
  kind: number;
  width: number | null;
  height: number | null;
  taken_at: number | null;
  day_key: string | null;
  place_id: number | null;
  camera: string | null;
  duration: number | null;
};

export type Person = {
  id: number;
  name: string | null;
  item_count: number;
  cover_asset: number;
  cover_width: number | null;
  cover_height: number | null;
  x: number;
  y: number;
  w: number;
  h: number;
};

export type Place = {
  id: number;
  city: string | null;
  admin: string | null;
  country: string | null;
  item_count: number;
};

export type Moment = { start: number; end: number; tags: string };
export type PersonSighting = { name: string | null; time: number | null };

const select = <Row>(db: Database, sql: string, params: SqlValue[] = []) => {
  const statement = db.prepare(sql);
  statement.bind(params);
  const rows: Row[] = [];
  while (statement.step()) rows.push(statement.getAsObject() as Row);
  statement.free();
  return rows;
};

export const readAssets = (db: Database) =>
  select<Asset>(
    db,
    `SELECT id, file_name, kind, width, height, taken_at, day_key, place_id, camera, duration
     FROM assets WHERE missing_since IS NULL
     ORDER BY taken_at IS NULL, taken_at DESC, id DESC`,
  );

export const readPeople = (db: Database) =>
  select<Person>(
    db,
    `SELECT c.id, p.name, a.id AS cover_asset, a.width AS cover_width, a.height AS cover_height,
            f.x, f.y, f.w, f.h,
            (SELECT COUNT(DISTINCT f2.asset_id) FROM faces f2
              JOIN assets a2 ON a2.id = f2.asset_id AND a2.missing_since IS NULL
              WHERE f2.cluster_id = c.id) AS item_count
     FROM clusters c
     LEFT JOIN people p ON p.id = c.person_id
     JOIN faces f ON f.id = c.cover_face_id
     JOIN assets a ON a.id = f.asset_id AND a.missing_since IS NULL
     WHERE c.size >= ?
     ORDER BY p.name IS NULL, c.size DESC`,
    [MIN_FACES_FOR_PERSON],
  );

export const readPlaces = (db: Database) =>
  select<Place>(
    db,
    `SELECT p.id, p.city, p.admin, p.country, COUNT(a.id) AS item_count
     FROM places p JOIN assets a ON a.place_id = p.id AND a.missing_since IS NULL
     GROUP BY p.id ORDER BY item_count DESC`,
  );

export const readPersonAssetIds = (db: Database, personId: number) =>
  new Set(
    select<{ asset_id: number }>(db, "SELECT DISTINCT asset_id FROM faces WHERE cluster_id = ?", [
      personId,
    ]).map((row) => row.asset_id),
  );

export const readAssetDetails = (db: Database, assetId: number) => ({
  sightings: select<PersonSighting>(
    db,
    `SELECT p.name, MIN(f.time) AS time FROM faces f
     JOIN clusters c ON c.id = f.cluster_id
     LEFT JOIN people p ON p.id = c.person_id
     WHERE f.asset_id = ? GROUP BY c.id ORDER BY p.name IS NULL, time`,
    [assetId],
  ),
  labels: select<{ label: string }>(
    db,
    "SELECT label FROM tags WHERE asset_id = ? ORDER BY confidence DESC LIMIT ?",
    [assetId, MAX_LABELS],
  ).map((row) => row.label),
  moments: select<Moment>(
    db,
    "SELECT start, end, tags FROM segments WHERE asset_id = ? AND tags != '' ORDER BY start",
    [assetId],
  ),
});

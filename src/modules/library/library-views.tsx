import type { LibraryManifest } from "@/api/library/api";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  cardClassName,
  FileIconFromFileType,
  FileType,
  formatDate,
} from "@/modules/dashboard/fs-utils";
import { useThumbnailSrc } from "@/modules/dashboard/hooks/use-thumbnail-src";
import { PreviewDialog, type PreviewItem } from "@/modules/dashboard/preview-dialog";
import { RiMapPin2Fill, RiUser3Fill } from "@remixicon/react";
import { useMemo, useState, type ReactNode } from "react";
import type { Database } from "sql.js";
import { AssetKind, readAssetDetails, type Asset, type Person, type Place } from "./library-db";

const PAGE_SIZE = 300;
const FACE_PADDING = 1.6;

const formatDuration = (seconds: number) => {
  const whole = Math.floor(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
};

const formatMonth = (dayKey: string | null) =>
  dayKey
    ? new Date(`${dayKey.slice(0, 7)}-01T00:00:00Z`).toLocaleDateString(undefined, {
        month: "long",
        year: "numeric",
        timeZone: "UTC",
      })
    : "Undated";

const hideImage = (event: { currentTarget: HTMLImageElement }) => {
  event.currentTarget.hidden = true;
};

const plainLabel = (label: string) => label.replaceAll("_", " ");

export const placeName = (place: Place) =>
  [place.city, place.admin, place.country].filter(Boolean).slice(0, 2).join(", ") || "Unknown";

export const NothingHere = ({ children }: { children: string }) => (
  <p className="px-6 py-2 text-[10px] text-gray-500 uppercase tracking-wide">{children}</p>
);

type LibraryItem = PreviewItem & { asset: Asset };

const toLibraryItem = (asset: Asset, manifest: LibraryManifest, enc: 0 | 1): LibraryItem | null => {
  const original = manifest.originals?.[asset.id];
  if (!original) return null;
  return {
    asset,
    fileId: original.id,
    name: asset.file_name,
    contentType: asset.kind === AssetKind.VIDEO ? "video/mp4" : "image/jpeg",
    thumbnail: original.key,
    key: original.key,
    enc,
  };
};

const TileThumbnail = ({ item }: { item: LibraryItem }) => {
  const src = useThumbnailSrc(item);
  if (!src) return null;
  return (
    <img
      src={src}
      alt={item.name}
      loading="lazy"
      onError={hideImage}
      className="absolute inset-0 size-full object-cover"
    />
  );
};

const DetailRow = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="pb-3">
    <p className="text-[10px] text-gray-500 uppercase tracking-wide pb-1">{label}</p>
    <div className="text-xs">{children}</div>
  </div>
);

const AssetDetails = ({
  db,
  asset,
  places,
  seek,
}: {
  db: Database;
  asset: Asset;
  places: Place[];
  seek: (seconds: number) => void;
}) => {
  const { sightings, labels, moments } = useMemo(() => readAssetDetails(db, asset.id), [db, asset]);
  const place = places.find((candidate) => candidate.id === asset.place_id);
  return (
    <>
      {asset.taken_at !== null && (
        <DetailRow label="Taken">{formatDate(asset.taken_at * 1000)}</DetailRow>
      )}
      {asset.width !== null && asset.height !== null && (
        <DetailRow label="Dimensions">
          {asset.width} x {asset.height}
        </DetailRow>
      )}
      {asset.duration !== null && (
        <DetailRow label="Length">{formatDuration(asset.duration)}</DetailRow>
      )}
      {place && <DetailRow label="Place">{placeName(place)}</DetailRow>}
      {asset.camera && <DetailRow label="Camera">{asset.camera}</DetailRow>}
      {sightings.length > 0 && (
        <DetailRow label="People">
          {sightings.map((person, index) =>
            person.time === null ? (
              <p key={index}>{person.name ?? "Unnamed"}</p>
            ) : (
              <button
                key={index}
                onClick={() => seek(person.time ?? 0)}
                className="block w-full text-left hover:bg-orange-50 dark:hover:bg-zinc-800 cursor-pointer"
              >
                {formatDuration(person.time)} {person.name ?? "Unnamed"}
              </button>
            ),
          )}
        </DetailRow>
      )}
      {moments.length > 0 && (
        <DetailRow label="Moments">
          {moments.map((moment) => (
            <button
              key={moment.start}
              onClick={() => seek(moment.start)}
              className="block w-full text-left py-1 border-b border-gray-100 dark:border-gray-800 hover:bg-orange-50 dark:hover:bg-zinc-800 cursor-pointer"
            >
              <span className="font-bold">{formatDuration(moment.start)}</span>{" "}
              {plainLabel(moment.tags.split(",").slice(0, 4).join(", "))}
            </button>
          ))}
        </DetailRow>
      )}
      {labels.length > 0 && (
        <DetailRow label="Labels">{labels.map(plainLabel).join(", ")}</DetailRow>
      )}
    </>
  );
};

const AssetTile = ({
  item,
  asset,
  onOpen,
}: {
  item: LibraryItem | null;
  asset: Asset;
  onOpen: () => void;
}) => {
  const isVideo = asset.kind === AssetKind.VIDEO;
  return (
    <button
      disabled={!item}
      onClick={onOpen}
      title={asset.file_name}
      className="relative size-[140px] overflow-hidden flex items-center justify-center border border-black dark:border-white bg-white dark:bg-zinc-900 transition-all enabled:cursor-pointer enabled:hover:shadow-[6px_6px_0px_0px_rgba(0,0,0,1)] dark:enabled:hover:shadow-[6px_6px_0px_0px_rgba(255,255,255,1)] enabled:hover:-translate-y-1"
    >
      <FileIconFromFileType
        fileType={isVideo ? FileType.VIDEO : FileType.IMAGE}
        className="size-14 drop-shadow-md"
      />
      {item && <TileThumbnail item={item} />}
      {isVideo && asset.duration !== null && (
        <span className="absolute bottom-0 right-0 px-1 text-[10px] font-bold bg-black text-white">
          {formatDuration(asset.duration)}
        </span>
      )}
    </button>
  );
};

export const AssetGrid = ({
  db,
  assets,
  manifest,
  enc,
  places,
}: {
  db: Database;
  assets: Asset[];
  manifest: LibraryManifest;
  enc: 0 | 1;
  places: Place[];
}) => {
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [openIndex, setOpenIndex] = useState<number | null>(null);

  const openable = useMemo(
    () => assets.flatMap((asset) => toLibraryItem(asset, manifest, enc) ?? []),
    [assets, manifest, enc],
  );
  const months = useMemo(() => {
    const groups = new Map<string, Asset[]>();
    for (const asset of assets.slice(0, visibleCount)) {
      const month = formatMonth(asset.day_key);
      groups.set(month, [...(groups.get(month) ?? []), asset]);
    }
    return [...groups];
  }, [assets, visibleCount]);

  if (assets.length === 0) return <NothingHere>Nothing here yet</NothingHere>;

  return (
    <div className="px-6 py-2">
      {months.map(([month, monthAssets]) => (
        <section key={month} className="pb-6">
          <h2 className="flex justify-between border-b border-black dark:border-white pb-1 mb-4 text-xs font-bold uppercase tracking-wider">
            {month}
            <span className="text-[10px] font-normal text-gray-500 tracking-wide">
              {monthAssets.length} {monthAssets.length === 1 ? "item" : "items"}
            </span>
          </h2>
          <div className="flex flex-wrap gap-4">
            {monthAssets.map((asset) => (
              <AssetTile
                key={asset.id}
                asset={asset}
                item={toLibraryItem(asset, manifest, enc)}
                onOpen={() =>
                  setOpenIndex(openable.findIndex((item) => item.asset.id === asset.id))
                }
              />
            ))}
          </div>
        </section>
      ))}
      {visibleCount < assets.length && (
        <Button variant="outline" onClick={() => setVisibleCount(visibleCount + PAGE_SIZE)}>
          Show more
        </Button>
      )}
      {openIndex !== null && (
        <PreviewDialog
          items={openable}
          index={openIndex}
          onIndexChange={setOpenIndex}
          onClose={() => setOpenIndex(null)}
          sidebar={(item, seek) => (
            <AssetDetails db={db} asset={item.asset} places={places} seek={seek} />
          )}
        />
      )}
    </div>
  );
};

const FaceCrop = ({
  person,
  objectKey,
  enc,
}: {
  person: Person;
  objectKey: string;
  enc: 0 | 1;
}) => {
  const src = useThumbnailSrc({ enc, key: objectKey, thumbnail: objectKey });
  const imageWidth = person.cover_width ?? 1;
  const imageHeight = person.cover_height ?? 1;
  const side = Math.min(
    Math.max(person.w * imageWidth, person.h * imageHeight) * FACE_PADDING,
    imageWidth,
    imageHeight,
  );
  const centerX = (person.x + person.w / 2) * imageWidth;
  const centerY = (person.y + person.h / 2) * imageHeight;
  const left = Math.min(Math.max(centerX - side / 2, 0), imageWidth - side);
  const top = Math.min(Math.max(centerY - side / 2, 0), imageHeight - side);
  if (!src) return null;
  return (
    <img
      src={src}
      alt=""
      loading="lazy"
      onError={hideImage}
      className="absolute max-w-none"
      style={{
        width: `${(imageWidth / side) * 100}%`,
        height: `${(imageHeight / side) * 100}%`,
        left: `${(-left / side) * 100}%`,
        top: `${(-top / side) * 100}%`,
      }}
    />
  );
};

const CollectionCard = ({
  icon,
  title,
  itemCount,
  onOpen,
}: {
  icon: ReactNode;
  title: string;
  itemCount: number;
  onOpen: () => void;
}) => (
  <button onClick={onOpen} className={cn("group text-left", cardClassName)}>
    <div className="flex justify-center items-center grow">{icon}</div>
    <div className="mt-3 border-t border-gray-100 dark:border-gray-800 pt-3 group-hover:border-black/10 dark:group-hover:border-white/10">
      <p className="text-xs truncate font-bold" title={title}>
        {title}
      </p>
      <p className="text-[10px] text-gray-500 mt-1 uppercase tracking-wide">
        {itemCount} {itemCount === 1 ? "item" : "items"}
      </p>
    </div>
  </button>
);

export const PeopleGrid = ({
  people,
  manifest,
  enc,
  onOpen,
}: {
  people: Person[];
  manifest: LibraryManifest;
  enc: 0 | 1;
  onOpen: (personId: number) => void;
}) => {
  if (people.length === 0) return <NothingHere>No people found yet</NothingHere>;
  return (
    <div className="flex flex-wrap gap-4 px-6 py-2">
      {people.map((person) => {
        const thumbnail = manifest.originals?.[person.cover_asset]?.key;
        return (
          <CollectionCard
            key={person.id}
            title={person.name ?? "Unnamed"}
            itemCount={person.item_count}
            onOpen={() => onOpen(person.id)}
            icon={
              <div className="relative size-20 overflow-hidden flex items-center justify-center">
                <RiUser3Fill className="size-14 text-primary drop-shadow-md" />
                {thumbnail && <FaceCrop person={person} objectKey={thumbnail} enc={enc} />}
              </div>
            }
          />
        );
      })}
    </div>
  );
};

export const PlacesGrid = ({
  places,
  onOpen,
}: {
  places: Place[];
  onOpen: (placeId: number) => void;
}) => {
  if (places.length === 0) return <NothingHere>No places found yet</NothingHere>;
  return (
    <div className="flex flex-wrap gap-4 px-6 py-2">
      {places.map((place) => (
        <CollectionCard
          key={place.id}
          title={placeName(place)}
          itemCount={place.item_count}
          onOpen={() => onOpen(place.id)}
          icon={<RiMapPin2Fill className="text-primary drop-shadow-md size-20" />}
        />
      ))}
    </div>
  );
};

import { LibraryAPI, type RemoteLibrary } from "@/api/library/api";
import { Shell } from "@/components/shell";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { Spinner } from "@/components/ui/spinner";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { formatDate } from "@/modules/dashboard/fs-utils";
import {
  AssetKind,
  readAssets,
  readPeople,
  readPersonAssetIds,
  readPlaces,
} from "@/modules/library/library-db";
import {
  AssetGrid,
  NothingHere,
  PeopleGrid,
  placeName,
  PlacesGrid,
} from "@/modules/library/library-views";
import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMemo } from "react";
import type { Database } from "sql.js";

const tabs = ["timeline", "people", "places", "videos"] as const;
type LibraryTab = (typeof tabs)[number];
type LibrarySearch = { tab: LibraryTab; person?: number; place?: number };

export const Route = createFileRoute("/library/$libraryId")({
  component: LibraryPage,
  validateSearch: (search: Record<string, unknown>): LibrarySearch => ({
    tab: tabs.find((tab) => tab === search.tab) ?? "timeline",
    person: typeof search.person === "number" ? search.person : undefined,
    place: typeof search.place === "number" ? search.place : undefined,
  }),
});

const LibraryContent = ({ library, db }: { library: RemoteLibrary; db: Database }) => {
  const { tab, person: personId, place: placeId } = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const { manifest } = library;

  const assets = useMemo(() => readAssets(db), [db]);
  const people = useMemo(() => readPeople(db), [db]);
  const places = useMemo(() => readPlaces(db), [db]);

  const shownAssets = useMemo(() => {
    if (tab === "videos") return assets.filter((asset) => asset.kind === AssetKind.VIDEO);
    if (tab === "places") return assets.filter((asset) => asset.place_id === placeId);
    if (tab === "people" && personId !== undefined) {
      const personAssets = readPersonAssetIds(db, personId);
      return assets.filter((asset) => personAssets.has(asset.id));
    }
    return assets;
  }, [db, assets, tab, personId, placeId]);

  const openedPerson = people.find((person) => person.id === personId);
  const openedPlace = places.find((place) => place.id === placeId);
  const openedName =
    tab === "people" && openedPerson
      ? (openedPerson.name ?? "Unnamed")
      : tab === "places" && openedPlace
        ? placeName(openedPlace)
        : null;

  const grid = (
    <AssetGrid
      key={`${tab}-${personId}-${placeId}`}
      db={db}
      assets={shownAssets}
      manifest={manifest}
      places={places}
    />
  );

  return (
    <Shell
      bar={
        <>
          <Breadcrumb>
            <BreadcrumbList className="h-7">
              <BreadcrumbItem>
                <BreadcrumbLink asChild>
                  <Link to="/library">Library</Link>
                </BreadcrumbLink>
              </BreadcrumbItem>
              <BreadcrumbSeparator />
              {openedName ? (
                <>
                  <BreadcrumbItem>
                    <BreadcrumbLink asChild>
                      <Link from={Route.fullPath} search={{ tab }}>
                        {manifest.name}
                      </Link>
                    </BreadcrumbLink>
                  </BreadcrumbItem>
                  <BreadcrumbSeparator />
                  <BreadcrumbItem>
                    <BreadcrumbPage>{openedName}</BreadcrumbPage>
                  </BreadcrumbItem>
                </>
              ) : (
                <BreadcrumbItem>
                  <BreadcrumbPage>{manifest.name}</BreadcrumbPage>
                </BreadcrumbItem>
              )}
            </BreadcrumbList>
          </Breadcrumb>
          <Tabs
            value={tab}
            onValueChange={(value) => navigate({ search: { tab: value as LibraryTab } })}
          >
            <TabsList>
              {tabs.map((name) => (
                <TabsTrigger key={name} value={name} className="capitalize">
                  {name}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
        </>
      }
      status={
        <>
          <span className="font-bold text-black dark:text-white">{assets.length} items</span>,
          synced {formatDate(manifest.generatedAt * 1000)}
        </>
      }
    >
      {tab === "people" && personId === undefined ? (
        <PeopleGrid
          people={people}
          manifest={manifest}
          onOpen={(person) => navigate({ search: { tab, person } })}
        />
      ) : tab === "places" && placeId === undefined ? (
        <PlacesGrid places={places} onOpen={(place) => navigate({ search: { tab, place } })} />
      ) : (
        grid
      )}
    </Shell>
  );
};

function LibraryPage() {
  const { libraryId } = Route.useParams();
  const {
    data: libraries,
    isPending,
    error: listError,
  } = useQuery({
    queryKey: LibraryAPI.listLibraries.key,
    queryFn: LibraryAPI.listLibraries.fn,
  });
  const library = libraries?.find(({ manifest }) => manifest.libraryID === libraryId);
  const { data: db, error: openError } = useQuery({
    queryKey: library ? LibraryAPI.openDatabase.key(library.manifest) : ["library-db"],
    queryFn: () => LibraryAPI.openDatabase.fn(library!.indexFile),
    enabled: Boolean(library),
    staleTime: Infinity,
  });

  if (library && db) return <LibraryContent library={library} db={db} />;
  return (
    <Shell bar={<span className="h-7" />} status="Loading library">
      {listError || openError || (!isPending && !library) ? (
        <NothingHere>
          {(listError ?? openError)?.message ?? "This library could not be opened"}
        </NothingHere>
      ) : (
        <div className="grid place-items-center h-full">
          <Spinner />
        </div>
      )}
    </Shell>
  );
}

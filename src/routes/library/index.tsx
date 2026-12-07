import { LibraryAPI } from "@/api/library/api";
import { Shell } from "@/components/shell";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { cn } from "@/lib/utils";
import { cardClassName } from "@/modules/dashboard/fs-utils";
import { RiFolderImageFill } from "@remixicon/react";
import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";

export const Route = createFileRoute("/library/")({
  component: LibrariesPage,
});

function LibrariesPage() {
  const {
    data: libraries,
    isPending,
    error,
  } = useQuery({
    queryKey: LibraryAPI.listLibraries.key,
    queryFn: LibraryAPI.listLibraries.fn,
  });
  const count = libraries?.length ?? 0;

  return (
    <Shell
      bar={<span className="h-7 flex items-center text-xs">Library</span>}
      status={
        <span className="font-bold text-black dark:text-white">
          {count} {count === 1 ? "library" : "libraries"}
        </span>
      }
    >
      {!isPending && count === 0 && (
        <Empty className="min-h-[80svh]">
          <EmptyHeader>
            <EmptyMedia variant="icon" className="bg-primary">
              <RiFolderImageFill className="text-primary-foreground" />
            </EmptyMedia>
            <EmptyTitle>
              {error ? "Could not open the libraries" : "Nothing to see here"}
            </EmptyTitle>
            <EmptyDescription>
              {error?.message ?? "Sync a library from the Mac app to view it here."}
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      )}
      <div className="flex flex-wrap gap-4 px-6 py-2">
        {libraries?.map(({ manifest }) => (
          <Link
            key={manifest.libraryID}
            to="/library/$libraryId"
            params={{ libraryId: manifest.libraryID }}
            search={{ tab: "timeline" }}
            className={cn("group", cardClassName)}
          >
            <div className="flex justify-center items-center grow">
              <RiFolderImageFill className="text-primary drop-shadow-md size-20" />
            </div>
            <div className="mt-3 border-t border-gray-100 dark:border-gray-800 pt-3 group-hover:border-black/10 dark:group-hover:border-white/10">
              <p className="text-xs truncate font-bold" title={manifest.name}>
                {manifest.name}
              </p>
              <p className="text-[10px] text-gray-500 mt-1 uppercase tracking-wide">
                {manifest.assetCount} items
              </p>
            </div>
          </Link>
        ))}
      </div>
    </Shell>
  );
}

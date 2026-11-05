import { authClient } from "@/lib/auth";
import { cn } from "@/lib/utils";
import { getFileSize } from "@/modules/dashboard/fs-utils";
import { useIsFetching, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";

const CELL_COUNT = 20;
const NEARLY_FULL = 0.9;

type StorageSession = { storageUsed: number; storageAllocated: number };

export const StorageMeter = () => {
  const queryClient = useQueryClient();
  const { data: storage } = useQuery({
    queryKey: ["storage"],
    queryFn: async () => (await authClient.getSession()).data?.user as unknown as StorageSession,
  });

  // uploads and deletes all end in a file list reload, so that is the signal to re-read usage
  const fileListsLoading = useIsFetching({ queryKey: ["list-files"] });
  useEffect(() => {
    if (fileListsLoading === 0) queryClient.invalidateQueries({ queryKey: ["storage"] });
  }, [fileListsLoading, queryClient]);

  if (!storage) return null;

  const { storageUsed, storageAllocated } = storage;
  const usedShare = storageAllocated > 0 ? Math.min(storageUsed / storageAllocated, 1) : 1;
  const filledCells = storageUsed > 0 ? Math.max(1, Math.round(usedShare * CELL_COUNT)) : 0;
  const left = Math.max(storageAllocated - storageUsed, 0);

  return (
    <div className="flex items-center gap-2">
      <span className="uppercase tracking-wider font-bold">Storage</span>
      <div
        role="progressbar"
        aria-label="Storage used"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(usedShare * 100)}
        className="flex gap-px border border-foreground p-px"
      >
        {Array.from({ length: CELL_COUNT }, (_, cell) => (
          <span
            key={cell}
            className={cn(
              "h-3 w-1.5",
              cell < filledCells
                ? usedShare >= NEARLY_FULL
                  ? "bg-destructive"
                  : "bg-primary"
                : "bg-foreground/10",
            )}
          />
        ))}
      </div>
      <span className="whitespace-nowrap">
        {storageAllocated > 0 ? `${getFileSize(left)} left` : "No storage"}
      </span>
    </div>
  );
};

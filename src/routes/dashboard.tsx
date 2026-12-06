import { Shell } from "@/components/shell";
import { FsBreadcrumbs } from "@/modules/dashboard/fs-breadcrumbs";
import { getFileSize } from "@/modules/dashboard/fs-utils";
import { useFolderItems } from "@/modules/dashboard/hooks/use-folder-items";
import { useExplorerStore } from "@/modules/dashboard/store/explorer-store";
import { NewFolder } from "@/modules/dashboard/view-uploads";
import { ViewOptions } from "@/modules/dashboard/view-options";
import { createFileRoute, Outlet } from "@tanstack/react-router";

export const Route = createFileRoute("/dashboard")({
  component: DashboardLayout,
});

function FolderStatus() {
  const { items } = useFolderItems();
  const selectedIds = useExplorerStore((s) => s.selectedIds);
  const selected = items.filter((item) => selectedIds.includes(item.id));
  const counted = selected.length > 0 ? selected : items;
  const size = counted.reduce((total, item) => total + item.size, 0);
  return (
    <>
      <span className="font-bold text-black dark:text-white">
        {counted.length} {counted.length === 1 ? "item" : "items"}
      </span>
      {selected.length > 0 && " selected"}, {getFileSize(size)}
    </>
  );
}

function DashboardLayout() {
  return (
    <Shell
      bar={
        <>
          <FsBreadcrumbs />
          <div className="flex items-center gap-2">
            <ViewOptions />
            <NewFolder />
          </div>
        </>
      }
      status={<FolderStatus />}
    >
      <Outlet />
    </Shell>
  );
}

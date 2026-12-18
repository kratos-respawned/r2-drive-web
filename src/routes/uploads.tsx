import { Shell } from "@/components/shell";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { Button } from "@/components/ui/button";
import { getFileSize, getFileSizeInKB } from "@/modules/dashboard/fs-utils";
import { useUploadStore } from "@/modules/dashboard/store/upload-store";
import { UploadsTable } from "@/modules/dashboard/uploads-table";
import { createFileRoute, Link } from "@tanstack/react-router";

export const Route = createFileRoute("/uploads")({
  component: RouteComponent,
});

function UploadsStatus() {
  const uploads = Object.values(useUploadStore((s) => s.uploads));
  const totalBytes = uploads.reduce(
    (total, upload) => total + upload.getSnapshot().context.file.size,
    0,
  );
  return (
    <>
      <span className="font-bold text-black dark:text-white">
        {uploads.length} {uploads.length === 1 ? "upload" : "uploads"}
      </span>
      , {getFileSize(getFileSizeInKB(totalBytes))}
    </>
  );
}

function ClearFinished() {
  const uploads = useUploadStore((s) => s.uploads);
  const removeUpload = useUploadStore((s) => s.removeUpload);
  const clearFinished = () => {
    for (const [id, upload] of Object.entries(uploads)) {
      if (upload.getSnapshot().matches("success")) removeUpload(id);
    }
  };
  return (
    <Button variant="outline" onClick={clearFinished}>
      Clear Finished
    </Button>
  );
}

function RouteComponent() {
  return (
    <Shell
      bar={
        <>
          <Breadcrumb>
            <BreadcrumbList className="h-7">
              <BreadcrumbItem>
                <BreadcrumbLink asChild>
                  <Link to="/dashboard/$" params={{ _splat: "" }}>
                    Home
                  </Link>
                </BreadcrumbLink>
              </BreadcrumbItem>
              <BreadcrumbSeparator />
              <BreadcrumbItem>
                <BreadcrumbPage>Uploads</BreadcrumbPage>
              </BreadcrumbItem>
            </BreadcrumbList>
          </Breadcrumb>
          <ClearFinished />
        </>
      }
      status={<UploadsStatus />}
    >
      <UploadsTable />
    </Shell>
  );
}

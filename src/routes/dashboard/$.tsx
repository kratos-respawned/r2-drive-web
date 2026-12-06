import { FilesAPI } from "@/api/files/api";
import { decryptName } from "@/lib/e2e/crypto";
import { currentKey } from "@/lib/e2e/key-store";
import { EmptyFolder } from "@/modules/dashboard/empty-folder";
import { FileView } from "@/modules/dashboard/files";
import { contentTypeFromName } from "@/modules/dashboard/fs-utils";
import { useFolderStructure } from "@/modules/dashboard/hooks/use-folder-structure";
import { useUploadStore } from "@/modules/dashboard/store/upload-store";
import { UploadingFile } from "@/modules/dashboard/uploading-file";
import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
export const Route = createFileRoute("/dashboard/$")({
  component: RouteComponent,
});

function RouteComponent() {
  const folderStructure = useFolderStructure();
  const { data, isPending } = useQuery({
    queryKey: FilesAPI.listFiles.key(folderStructure),
    queryFn: async () => {
      const listing = await FilesAPI.listFiles.fn(folderStructure);
      const key = currentKey();
      const items = await Promise.all(
        listing.items.map(async (item) => {
          const name = await decryptName(key, item.name);
          return {
            ...item,
            name,
            contentType: item.enc ? contentTypeFromName(name) : item.contentType,
          };
        }),
      );
      return { ...listing, items };
    },
    refetchOnMount: false,
    refetchOnWindowFocus: false,
  });
  const uploads = useUploadStore((s) => s.uploads);
  const entries = Object.entries(uploads);
  if (isPending) return <div></div>;
  if (data?.items.length === 0) {
    return <EmptyFolder />;
  }
  return (
    <>
      <div className="flex flex-wrap gap-4 px-6 py-2">
        {data?.items.map((file) => (
          <FileView file={file} key={file.id} />
        ))}
        {entries.map(([id, actor]) => (
          <UploadingFile key={id} actor={actor} />
        ))}
      </div>
    </>
  );
}

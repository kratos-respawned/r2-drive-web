import { FilesAPI } from "@/api/files/api";
import type { FileObject } from "@/api/files/dto";
import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { useExplorerStore, type SortField } from "../store/explorer-store";
import { useFolderStructure } from "./use-folder-structure";

const compareBy: Record<SortField, (a: FileObject, b: FileObject) => number> = {
  name: (a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }),
  kind: (a, b) => a.contentType.localeCompare(b.contentType),
  size: (a, b) => b.size - a.size,
  modified: (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
};

const isFolder = (file: FileObject) => file.contentType === "folder";

export const useFolderItems = () => {
  const path = useFolderStructure();
  const showHidden = useExplorerStore((s) => s.showHidden);
  const sortField = useExplorerStore((s) => s.sortField);
  const { data, isPending } = useQuery({
    queryKey: [...FilesAPI.listFiles.key(path), showHidden],
    queryFn: () => FilesAPI.listFiles.fn(path, showHidden),
    refetchOnMount: false,
    refetchOnWindowFocus: false,
  });
  const items = useMemo(
    () =>
      [...(data?.items ?? [])].sort(
        (a, b) =>
          Number(isFolder(b)) - Number(isFolder(a)) ||
          compareBy[sortField](a, b) ||
          compareBy.name(a, b),
      ),
    [data, sortField],
  );
  return { items, isPending };
};

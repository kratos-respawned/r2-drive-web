import type { FileObject } from "@/api/files/dto";
import { decryptPath } from "@/lib/e2e/crypto";
import { currentKey } from "@/lib/e2e/key-store";
import { useQuery } from "@tanstack/react-query";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { formatDate, getFileSize } from "./fs-utils";

export const FileInfo = ({ file, onClose }: { file?: FileObject; onClose: () => void }) => {
  const { data: plainPath } = useQuery({
    queryKey: ["plain-path", file?.path],
    queryFn: () => decryptPath(currentKey(), file?.path ?? ""),
    enabled: file !== undefined,
  });
  if (!file) return null;
  const isFolder = file.contentType === "folder";
  const rows = [
    ["Kind", file.contentType],
    ...(isFolder ? [] : [["Size", getFileSize(file.size)]]),
    ["Where", `/${plainPath ?? ""}`],
    ["Created", formatDate(file.createdAt)],
    ["Modified", formatDate(file.updatedAt)],
  ];
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="border border-black dark:border-white ring-0 shadow-[6px_6px_0px_0px_rgba(0,0,0,1)] dark:shadow-[6px_6px_0px_0px_rgba(255,255,255,1)]">
        <DialogHeader>
          <DialogTitle className="truncate pr-8">{file.name}</DialogTitle>
        </DialogHeader>
        <dl className="grid grid-cols-[72px_minmax(0,1fr)] gap-x-4 gap-y-2 border-t pt-3">
          {rows.map(([label, value]) => (
            <div key={label} className="contents">
              <dt className="text-[10px] text-gray-500 uppercase tracking-wide">{label}</dt>
              <dd className="text-xs break-all">{value}</dd>
            </div>
          ))}
        </dl>
      </DialogContent>
    </Dialog>
  );
};

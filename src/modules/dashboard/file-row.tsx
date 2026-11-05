import { cn } from "@/lib/utils";
import type { ReactNode } from "react";
import { formatDate } from "./fs-utils";

export const listColumns = "grid grid-cols-[minmax(0,1fr)_72px_88px_168px] items-center gap-4 px-2";

export const FileRow = ({
  id,
  icon,
  label,
  kind,
  size,
  modified,
  hidden,
  selected,
  onOpen,
}: {
  id: number;
  icon: ReactNode;
  label: ReactNode;
  kind: string;
  size: string;
  modified: Date | string;
  hidden: boolean;
  selected: boolean;
  onOpen: () => void;
}) => (
  <div
    data-file-id={id}
    onDoubleClick={onOpen}
    className={cn(
      listColumns,
      "py-1.5 border-b border-gray-100 dark:border-gray-800 hover:bg-orange-50 dark:hover:bg-zinc-800 in-data-[state=open]:bg-orange-50 dark:in-data-[state=open]:bg-zinc-800 cursor-pointer",
      selected && "bg-orange-50 dark:bg-zinc-800 outline outline-black dark:outline-white",
      hidden && "opacity-60",
    )}
  >
    <div className="flex items-center gap-2 min-w-0">
      {icon}
      <div className="min-w-0 grow">{label}</div>
    </div>
    <span className="text-[10px] text-gray-500 uppercase tracking-wide">{kind}</span>
    <span className="text-[10px] text-gray-500 uppercase tracking-wide">{size}</span>
    <span className="text-[10px] text-gray-500 uppercase tracking-wide">
      {formatDate(modified)}
    </span>
  </div>
);

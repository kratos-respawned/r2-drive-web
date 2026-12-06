import { FilesAPI } from "@/api/files/api";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger,
} from "@/components/ui/context-menu";
import { Input } from "@/components/ui/input";
import { queryClient } from "@/lib/query";
import { encryptName } from "@/lib/e2e/crypto";
import { currentKey } from "@/lib/e2e/key-store";
import { cn } from "@/lib/utils";
import { RiFolder3Fill } from "@remixicon/react";
import { useMutation } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { FileRow } from "./file-row";
import { cardClassName, isHiddenName, isInHiddenFolder, selectedCardClassName } from "./fs-utils";
import { useFolderStructure } from "./hooks/use-folder-structure";
import { useExplorerStore } from "./store/explorer-store";

export const Folder = ({
  name,
  id,
  path,
  updatedAt,
}: {
  path: string;
  name: string;
  id: number;
  updatedAt: Date | string;
}) => {
  const folderStructure = useFolderStructure();
  const view = useExplorerStore((s) => s.view);
  const selected = useExplorerStore((s) => s.selectedIds.includes(id));
  const setInfoId = useExplorerStore((s) => s.setInfoId);
  const hidden = isHiddenName(name);
  const readOnly = hidden || isInHiddenFolder(folderStructure);
  const url = path.replace(/^\/+|\/+$/g, "");

  const [isRenaming, setIsRenaming] = useState(false);
  const [newName, setNewName] = useState(name);
  const renameRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const navigate = useNavigate();

  const deleteFolder = useMutation({
    mutationFn: async () => {
      await FilesAPI.deleteFile(id);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: FilesAPI.listFiles.key(folderStructure) });
    },
  });
  const renameFolder = useMutation({
    mutationFn: async () => {
      const encryptedName = await encryptName(currentKey(), newName.trim());
      await FilesAPI.updateFile({ id, name: encryptedName, parentPath: folderStructure });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: FilesAPI.listFiles.key(folderStructure) });
    },
    onError: (error) => {
      setNewName(name);
      toast.error(error.message);
    },
  });

  const openFolder = () => {
    if (isRenaming || deleteFolder.isPending) {
      return;
    }
    navigate({
      to: "/dashboard/$",
      params: { _splat: url },
    });
  };

  useEffect(() => {
    if (!isRenaming) return;

    const timeoutId = setTimeout(() => {
      inputRef.current?.focus();
      inputRef.current?.select();
    }, 0);

    const handleClickOutside = (event: MouseEvent) => {
      if (renameRef.current && !renameRef.current.contains(event.target as Node)) {
        setNewName(name);
        setIsRenaming(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);

    return () => {
      clearTimeout(timeoutId);
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [isRenaming]);

  const nameLabel = isRenaming ? (
    <div ref={renameRef} className="max-w-[130px] h-[15px]">
      <Input
        ref={inputRef}
        className=" w-full px-0 py-0 max-h-[15px] block"
        type="text"
        value={newName}
        onChange={(e) => setNewName(e.target.value)}
        onKeyDown={(e) => {
          console.log(e.key);
          if (e.key === "Enter" || e.key === "Escape") {
            e.preventDefault();
            e.stopPropagation();
            renameFolder.mutate();
            setIsRenaming(false);
          }
        }}
      />
    </div>
  ) : (
    <p className="text-xs truncate font-bold" title={name}>
      {view === "list" || name.length <= 15 ? name : name.slice(0, 15) + "..."}
    </p>
  );

  return (
    <ContextMenu>
      <ContextMenuTrigger>
        {view === "list" ? (
          <FileRow
            id={id}
            icon={<RiFolder3Fill className="text-primary drop-shadow-md size-5" />}
            label={nameLabel}
            kind="folder"
            size="--"
            modified={updatedAt}
            hidden={hidden}
            selected={selected}
            onOpen={openFolder}
          />
        ) : (
          <div
            data-file-id={id}
            tabIndex={isRenaming ? undefined : 1}
            onDoubleClick={openFolder}
            className={cn(
              "group",
              cardClassName,
              selected && selectedCardClassName,
              hidden && "opacity-60",
            )}
          >
            <div className="flex justify-center items-center grow">
              <RiFolder3Fill
                className={cn(
                  " text-primary drop-shadow-md size-20 ",
                  renameFolder.isPending ? "animate-pulse" : "",
                )}
              />
            </div>
            <div className="mt-3 border-t border-gray-100 dark:border-gray-800 pt-3 group-hover:border-black/10 dark:group-hover:border-white/10">
              {nameLabel}
              <p className="text-[10px] text-gray-500 mt-1 uppercase tracking-wide">folder</p>
            </div>
          </div>
        )}
      </ContextMenuTrigger>
      <ContextMenuContent>
        <ContextMenuItem asChild>
          <Link to="/dashboard/$" params={{ _splat: url }}>
            Open
          </Link>
        </ContextMenuItem>
        <ContextMenuItem onClick={() => setInfoId(id)}>Get Info</ContextMenuItem>
        {!readOnly && (
          <>
            <ContextMenuItem
              onClick={() => {
                setIsRenaming(true);
              }}
            >
              Rename
            </ContextMenuItem>
            <ContextMenuItem variant="destructive" onClick={() => deleteFolder.mutate()}>
              Delete
            </ContextMenuItem>
          </>
        )}
      </ContextMenuContent>
    </ContextMenu>
  );
};

import { FilesAPI } from "@/api/files/api";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger,
} from "@/components/ui/context-menu";
import { Input } from "@/components/ui/input";
import { encryptName } from "@/lib/e2e/crypto";
import { currentKey } from "@/lib/e2e/key-store";
import { queryClient } from "@/lib/query";
import { cn } from "@/lib/utils";
import { RiLockUnlockLine } from "@remixicon/react";
import { useMutation } from "@tanstack/react-query";
import { Avatar as AvatarPrimitive } from "radix-ui";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import {
  cardClassName,
  downloadFileFromFileId,
  FileIconFromFileType,
  getFileSize,
  isHiddenName,
  isInHiddenFolder,
  openFileInNewTabFromFileId,
  selectedCardClassName,
  type FileTypeEnum,
} from "./fs-utils";
import { FileRow } from "./file-row";
import { useFolderStructure } from "./hooks/use-folder-structure";
import { useExplorerStore } from "./store/explorer-store";

export const GenericFile = ({
  name,
  id,
  type,
  sizeInKB,
  storageKey,
  enc,
  thumbnailSrc,
  updatedAt,
}: {
  name: string;
  id: number;
  type: FileTypeEnum;
  sizeInKB: number;
  storageKey: string | null;
  enc: 0 | 1;
  thumbnailSrc: string | undefined;
  updatedAt: Date | string;
}) => {
  const folderStructure = useFolderStructure();
  const view = useExplorerStore((s) => s.view);
  const selected = useExplorerStore((s) => s.selectedIds.includes(id));
  const setPreviewId = useExplorerStore((s) => s.setPreviewId);
  const setInfoId = useExplorerStore((s) => s.setInfoId);
  const hidden = isHiddenName(name);
  const readOnly = hidden || isInHiddenFolder(folderStructure);
  const driveFile = { id, name, key: storageKey, enc };

  const [isRenaming, setIsRenaming] = useState(false);
  const [newName, setNewName] = useState(name);
  const renameRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const deleteFile = useMutation({
    mutationFn: async () => {
      await FilesAPI.deleteFile(id);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: FilesAPI.listFiles.key(folderStructure) });
    },
  });
  const renameFile = useMutation({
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

  const openFile = () => {
    if (isRenaming || deleteFile.isPending) {
      return;
    }
    setPreviewId(id);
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
            renameFile.mutate();
            setIsRenaming(false);
          }
        }}
      />
    </div>
  ) : (
    <div className="flex items-center gap-1 min-w-0">
      {!enc && (
        <span title="Not encrypted: uploaded before encryption" className="shrink-0">
          <RiLockUnlockLine aria-label="Not encrypted" className="size-3 text-orange-600" />
        </span>
      )}
      <p className="text-xs truncate font-bold" title={name}>
        {view === "list" || name.length <= 15 ? name : name.slice(0, 15) + "..."}
      </p>
    </div>
  );

  const icon = (
    <AvatarPrimitive.Root>
      {thumbnailSrc && (
        <AvatarPrimitive.Image
          src={thumbnailSrc}
          alt={name}
          className={cn("object-cover", view === "list" ? "size-5" : "size-20")}
        />
      )}
      <AvatarPrimitive.Fallback>
        <FileIconFromFileType
          fileType={type}
          className={cn(
            "drop-shadow-md",
            view === "list" ? "size-5" : "size-20",
            deleteFile.isPending ? "animate-pulse" : "",
          )}
        />
      </AvatarPrimitive.Fallback>
    </AvatarPrimitive.Root>
  );

  return (
    <ContextMenu>
      <ContextMenuTrigger>
        {view === "list" ? (
          <FileRow
            id={id}
            icon={icon}
            label={nameLabel}
            kind={type}
            size={getFileSize(sizeInKB)}
            modified={updatedAt}
            hidden={hidden}
            selected={selected}
            onOpen={openFile}
          />
        ) : (
          <div
            data-file-id={id}
            tabIndex={isRenaming ? undefined : 1}
            className={cn(
              "group",
              cardClassName,
              selected && selectedCardClassName,
              hidden && "opacity-60",
            )}
          >
            <div onDoubleClick={openFile} className="flex justify-center items-center grow">
              {icon}
            </div>
            <div className="mt-3 border-t border-gray-100 dark:border-gray-800 pt-3 group-hover:border-black/10 dark:group-hover:border-white/10">
              {nameLabel}
              <p className="text-[10px] text-gray-500 mt-1 uppercase tracking-wide">
                {getFileSize(sizeInKB)} • {type}
              </p>
            </div>
          </div>
        )}
      </ContextMenuTrigger>
      <ContextMenuContent>
        <ContextMenuItem onClick={openFile}>Open</ContextMenuItem>
        {enc === 1 && (
          <ContextMenuItem onClick={() => openFileInNewTabFromFileId(driveFile)}>
            Open in New Tab
          </ContextMenuItem>
        )}
        <ContextMenuItem onClick={() => downloadFileFromFileId(driveFile)}>
          Download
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
            <ContextMenuItem variant="destructive" onClick={() => deleteFile.mutate()}>
              Delete
            </ContextMenuItem>
          </>
        )}
      </ContextMenuContent>
    </ContextMenu>
  );
};

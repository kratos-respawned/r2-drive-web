import type { FileObject } from "@/api/files/dto";
import { GenericFile } from "./file";
import { Folder } from "./folder";
import { FileType, getFileType } from "./fs-utils";
import { useThumbnailSrc } from "./hooks/use-thumbnail-src";

export const FileView = ({ file }: { file: FileObject }) => {
  const fileType = getFileType(file.contentType);
  const thumbnailSrc = useThumbnailSrc(file);

  switch (fileType) {
    case FileType.FOLDER:
      return <Folder path={file.path} id={file.id} name={file.name} updatedAt={file.updatedAt} />;
    default:
      return (
        <GenericFile
          name={file.name}
          id={file.id}
          type={fileType}
          sizeInKB={file.size}
          storageKey={file.key}
          enc={file.enc}
          thumbnailSrc={thumbnailSrc}
          updatedAt={file.updatedAt}
        />
      );
  }
};

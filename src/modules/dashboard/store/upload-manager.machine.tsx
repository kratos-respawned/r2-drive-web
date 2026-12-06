import { FilesAPI } from "@/api/files/api";
import { router } from "@/App";
import { encryptedSize, nameError } from "@/lib/e2e/crypto";
import { queryClient } from "@/lib/query";
import { nanoid } from "nanoid";
import { toast } from "sonner";
import { assign, setup } from "xstate";
import { createUploadMachine } from "./files.machine";
import type {
  UploadMachineInput,
  UploadManagerContext,
  UploadManagerEvent,
} from "./fs-machine.types";
import { useUploadStore } from "./upload-store";

const MAX_CONCURRENT_UPLOADS = 3;
const MAX_UPLOAD_BYTES = 5368709120;

const uploadProblem = (file: File) =>
  nameError(file.name) ??
  (encryptedSize(file.size) > MAX_UPLOAD_BYTES
    ? "File is larger than the 5 GB upload limit."
    : null);

const uploadItemMachine = createUploadMachine();

export const uploadManagerMachine = setup({
  types: {
    context: {} as UploadManagerContext,
    events: {} as UploadManagerEvent,
  },

  actors: {
    uploadItem: uploadItemMachine,
  },

  actions: {
    spawnUploads: assign(({ context, event, spawn, self }) => {
      if (event.type !== "FILES_SELECTED") return {};
      const { addUpload } = useUploadStore.getState();
      const newIds: string[] = [];
      const files = event.files.filter((file) => uploadProblem(file) === null);
      const skipped = event.files.filter((file) => uploadProblem(file) !== null);
      if (skipped.length > 0) {
        toast.error(`Skipped ${skipped.length} file(s) that cannot be uploaded`, {
          description: skipped.map((file) => `${file.name}: ${uploadProblem(file)}`).join("; "),
        });
      }
      if (files.length === 0) return {};
      toast("Uploading files...", {
        action: {
          label: "View",
          onClick: () => {
            router.navigate({ to: "/uploads" });
          },
        },
      });
      for (const file of files) {
        const id = nanoid();
        const actor = spawn("uploadItem", {
          id,
          input: {
            id,
            file,
            parentPath: event.parentPath,
            parentRef: self,
          } satisfies UploadMachineInput,
        });
        addUpload(id, actor);
        newIds.push(id);
      }
      return {
        pendingIds: [...context.pendingIds, ...newIds],
      };
    }),

    startNext: assign(({ context }) => {
      const { uploads } = useUploadStore.getState();
      const activeCount = context.activeIds.length;
      const toStart = Math.min(MAX_CONCURRENT_UPLOADS - activeCount, context.pendingIds.length);
      if (toStart <= 0) return {};
      const idsToStart = context.pendingIds.slice(0, toStart);
      for (const id of idsToStart) {
        const ref = uploads[id];
        if (ref) ref.send({ type: "START" });
      }
      return {
        pendingIds: context.pendingIds.slice(toStart),
        activeIds: [...context.activeIds, ...idsToStart],
      };
    }),

    removeFromActive: assign(({ context, event }) => {
      if (event.type !== "UPLOAD_FINISHED") return {};
      queryClient.invalidateQueries({ queryKey: FilesAPI.listFiles.key(event.parentPath) });
      return {
        activeIds: context.activeIds.filter((id) => id !== event.id),
      };
    }),
  },
}).createMachine({
  /** @xstate-layout N4IgpgJg5mDOIC5QFcAOAbA9gQwgWWwDtsYAnAOgEsJ0wBiAMQEkAZAUQGUB9Dt9gYQAqbACIBtAAwBdRKFSZYlAC6VMhWSAAeiACwBGcgE5jJ06YA0IAJ6IAHAYCsE5xP0BmAOxu3ANkM+AXwDLNCxcAmIyKhp6AFUABRYAeQBBES5mADkmDgAJUUkZJBB5RRU1DRsEPVsAJiMHNz03HVrDPWbXW0ttBFqPB3Jm2rqdCVtDWx8HIOCQQkwIOA1QnHwiEjBSDVLlVXVi3oBaH3IXc4vnD0sqo8GzBynanx83V1qgkIw1iM2KaloOwUewqh0Q7XIrxGelqOjMxhuiDebiMeh89gmtQcHW8swCQA */

  id: "uploadManager",
  initial: "idle",
  context: {
    pendingIds: [],
    activeIds: [],
  },

  states: {
    idle: {
      on: {
        FILES_SELECTED: {
          actions: ["spawnUploads", "startNext"],
        },
        UPLOAD_FINISHED: {
          actions: ["removeFromActive", "startNext"],
        },
      },
    },
  },
});
export type UploadMachineMachine = typeof uploadManagerMachine;

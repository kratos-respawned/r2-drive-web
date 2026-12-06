import { KeysAPI } from "@/api/keys/api";
import { makeKeyCheck, verifyKeyCheck } from "@/lib/e2e/crypto";
import { loadStoredKey, unlockDrive, useDriveKey } from "@/lib/e2e/key-store";
import { RiHardDrive3Fill } from "@remixicon/react";
import { useQuery } from "@tanstack/react-query";
import { CreateKeyForm } from "./create-key-form";
import { UnlockForm } from "./unlock-form";

export const KeyGate = ({ userId, children }: { userId: string; children: React.ReactNode }) => {
  const unlocked = useDriveKey((state) => state.userId === userId && state.key !== null);
  const { data, isPending, error } = useQuery({
    queryKey: KeysAPI.getCheck.key(userId),
    queryFn: async () => {
      const storedKey = await loadStoredKey(userId).catch(() => undefined);
      let check = await KeysAPI.getCheck.fn();
      if (storedKey && !check) {
        check = await makeKeyCheck(storedKey);
        await KeysAPI.setCheck(check);
      }
      if (check && storedKey && (await verifyKeyCheck(storedKey, check))) {
        unlockDrive(userId, storedKey);
      }
      return { check };
    },
    enabled: !unlocked,
  });

  if (unlocked) return children;
  if (isPending) return <div className="grid place-items-center h-screen">Unlocking...</div>;
  if (error) {
    return (
      <div className="grid place-items-center h-screen">
        Could not check your recovery key: {error.message}
      </div>
    );
  }
  return (
    <div className="bg-muted flex min-h-svh flex-col items-center justify-center gap-6 p-6 md:p-10">
      <div className="flex w-full max-w-md flex-col gap-6">
        <div className="flex items-center gap-2 self-center font-medium">
          <div className="bg-primary text-primary-foreground flex size-6 items-center justify-center rounded-md">
            <RiHardDrive3Fill className="size-4" />
          </div>
          Acme Inc.
        </div>
        {data.check ? (
          <UnlockForm userId={userId} check={data.check} />
        ) : (
          <CreateKeyForm userId={userId} />
        )}
      </div>
    </div>
  );
};

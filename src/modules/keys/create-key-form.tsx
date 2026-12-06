import { KeysAPI } from "@/api/keys/api";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Spinner } from "@/components/ui/spinner";
import { createRecoveryKey, driveKeyFromRecoveryKey, makeKeyCheck } from "@/lib/e2e/crypto";
import { storeKey, unlockDrive } from "@/lib/e2e/key-store";
import { queryClient } from "@/lib/query";
import { useMutation } from "@tanstack/react-query";
import { isAxiosError } from "axios";
import { useState } from "react";
import { toast } from "sonner";

export function CreateKeyForm({ userId }: { userId: string }) {
  const [recoveryKey, setRecoveryKey] = useState<string | null>(null);
  const [isSaved, setIsSaved] = useState(false);

  const saveKeyCheck = useMutation({
    mutationFn: async (text: string) => {
      const key = await driveKeyFromRecoveryKey(text);
      if (!key) throw new Error("The new recovery key could not be read");
      await KeysAPI.setCheck(await makeKeyCheck(key));
      return key;
    },
    onSuccess: async (key) => {
      await storeKey(userId, key).catch(() =>
        toast.error(
          "This browser could not save the key. You will need to enter it again next time.",
        ),
      );
      unlockDrive(userId, key);
    },
    onError: (error) => {
      if (isAxiosError(error) && error.response?.status === 409) {
        toast.error("A recovery key was already set up on another device. Enter that key instead.");
        queryClient.invalidateQueries({ queryKey: KeysAPI.getCheck.key(userId) });
        return;
      }
      toast.error(error.message);
    },
  });

  const copyRecoveryKey = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success("Recovery key copied");
    } catch {
      toast.error("Could not copy. Select the key and copy it by hand.");
    }
  };

  return (
    <Card>
      <CardHeader className="text-center">
        <CardTitle className="text-xl">Set up encryption</CardTitle>
        <CardDescription>
          Your files, thumbnails and names are encrypted in this browser with a recovery key. The
          server never sees it. If you lose it, nobody can recover your files.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {recoveryKey === null ? (
          <Button className="w-full" onClick={() => setRecoveryKey(createRecoveryKey())}>
            Create recovery key
          </Button>
        ) : (
          <FieldGroup>
            <Field>
              <FieldLabel>Your recovery key</FieldLabel>
              <p className="border bg-background p-3 font-mono text-sm break-all select-all">
                {recoveryKey}
              </p>
              <Button variant="outline" onClick={() => copyRecoveryKey(recoveryKey)}>
                Copy
              </Button>
            </Field>
            <Field orientation="horizontal">
              <input
                id="recovery-key-saved"
                type="checkbox"
                className="accent-primary size-4"
                checked={isSaved}
                onChange={(event) => setIsSaved(event.target.checked)}
              />
              <FieldLabel htmlFor="recovery-key-saved">
                I saved this key somewhere safe. It is shown only once.
              </FieldLabel>
            </Field>
            <Button
              disabled={!isSaved || saveKeyCheck.isPending}
              onClick={() => saveKeyCheck.mutate(recoveryKey)}
            >
              {saveKeyCheck.isPending ? (
                <>
                  <Spinner />
                  Saving...
                </>
              ) : (
                "Continue"
              )}
            </Button>
          </FieldGroup>
        )}
      </CardContent>
    </Card>
  );
}

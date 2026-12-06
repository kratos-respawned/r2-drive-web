import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { driveKeyFromRecoveryKey, parseRecoveryKey, verifyKeyCheck } from "@/lib/e2e/crypto";
import { storeKey, unlockDrive } from "@/lib/e2e/key-store";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";

const unlockSchema = z.object({
  recoveryKey: z
    .string()
    .refine(
      (text) => parseRecoveryKey(text) !== null,
      "A recovery key has 52 letters and digits, in groups of 4.",
    ),
});

export function UnlockForm({ userId, check }: { userId: string; check: string }) {
  const form = useForm<z.infer<typeof unlockSchema>>({
    resolver: zodResolver(unlockSchema),
    defaultValues: { recoveryKey: "" },
  });

  const unlock = form.handleSubmit(async ({ recoveryKey }) => {
    const key = await driveKeyFromRecoveryKey(recoveryKey);
    if (!key || !(await verifyKeyCheck(key, check))) {
      form.setError("recoveryKey", { message: "This recovery key does not match your drive." });
      return;
    }
    await storeKey(userId, key).catch(() =>
      toast.error(
        "This browser could not save the key. You will need to enter it again next time.",
      ),
    );
    unlockDrive(userId, key);
  });

  return (
    <Card>
      <CardHeader className="text-center">
        <CardTitle className="text-xl">Enter your recovery key</CardTitle>
        <CardDescription>
          Your files are encrypted. Enter the recovery key you saved when you set up your drive.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={unlock}>
          <FieldGroup>
            <Controller
              name="recoveryKey"
              control={form.control}
              render={({ field, fieldState }) => (
                <Field>
                  <FieldLabel htmlFor={field.name}>Recovery key</FieldLabel>
                  <Input
                    id={field.name}
                    type="text"
                    placeholder="XXXX-XXXX-XXXX-..."
                    autoComplete="off"
                    spellCheck={false}
                    className="font-mono"
                    {...field}
                  />
                  {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
                </Field>
              )}
            />
            <Field>
              <Button type="submit" disabled={form.formState.isSubmitting}>
                {form.formState.isSubmitting ? "Checking..." : "Unlock"}
              </Button>
              <FieldDescription className="text-center">
                The key stays in this browser. It is never sent to the server.
              </FieldDescription>
            </Field>
          </FieldGroup>
        </form>
      </CardContent>
    </Card>
  );
}

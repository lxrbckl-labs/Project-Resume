import { PASSWORD_MIN_LENGTH } from "@resume/schema";
import { useMutation } from "@tanstack/react-query";
import { type FormEvent, useEffect, useId, useState } from "react";
import { toast } from "sonner";
import { errorMessage } from "@/app/format";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { api } from "@/lib/api";

/** The current password, then the new one twice. Other browsers are signed out when it changes. */
export function ChangePasswordDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const id = useId();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");

  useEffect(() => {
    if (open) {
      setCurrent("");
      setNext("");
      setConfirm("");
    }
  }, [open]);

  const change = useMutation({
    mutationFn: () => api.auth.changePassword(current, next),
    onSuccess: () => {
      toast.success("Password changed", {
        description: "Other browsers were signed out. Agent tokens keep working.",
      });
      onOpenChange(false);
    },
    onError: (error) =>
      toast.error("Could not change the password", { description: errorMessage(error) }),
  });

  const tooShort = next.length > 0 && next.length < PASSWORD_MIN_LENGTH;
  const mismatch = confirm.length > 0 && confirm !== next;
  const ready =
    current.length > 0 &&
    next.length >= PASSWORD_MIN_LENGTH &&
    confirm === next &&
    !change.isPending;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (ready) change.mutate();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={submit} className="grid gap-5">
          <DialogHeader>
            <DialogTitle>Change password</DialogTitle>
            <DialogDescription>
              You stay signed in here. Every other browser is signed out.
            </DialogDescription>
          </DialogHeader>
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor={`${id}-current`}>Current password</FieldLabel>
              <Input
                id={`${id}-current`}
                type="password"
                autoComplete="current-password"
                autoFocus
                value={current}
                onChange={(event) => setCurrent(event.target.value)}
              />
            </Field>
            <Field data-invalid={tooShort || undefined}>
              <FieldLabel htmlFor={`${id}-next`}>New password</FieldLabel>
              <Input
                id={`${id}-next`}
                type="password"
                autoComplete="new-password"
                maxLength={200}
                aria-invalid={tooShort || undefined}
                value={next}
                onChange={(event) => setNext(event.target.value)}
              />
              <FieldDescription>At least {PASSWORD_MIN_LENGTH} characters.</FieldDescription>
            </Field>
            <Field data-invalid={mismatch || undefined}>
              <FieldLabel htmlFor={`${id}-confirm`}>Confirm new password</FieldLabel>
              <Input
                id={`${id}-confirm`}
                type="password"
                autoComplete="new-password"
                maxLength={200}
                aria-invalid={mismatch || undefined}
                value={confirm}
                onChange={(event) => setConfirm(event.target.value)}
              />
              {mismatch ? <FieldError>The passwords do not match.</FieldError> : null}
            </Field>
          </FieldGroup>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={!ready}>
              {change.isPending ? <Spinner data-icon="inline-start" /> : null}
              Change password
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

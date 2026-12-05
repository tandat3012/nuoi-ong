"use client";

import { useId, useState, type ReactNode } from "react";
import { Button } from "@/shared/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/shared/components/ui/dialog";
import { ErrorAlert } from "@/shared/components/ui/error-alert";
import { validateFormControls } from "@/shared/lib/form-validation";
import { cn } from "@/shared/lib/utils";

export function FormDialog({
  title,
  description,
  submitLabel = "Lưu",
  contentClassName,
  afterFields,
  onSubmit,
  onClose,
  errorMessage,
  children,
}: {
  title: string;
  description: string;
  submitLabel?: string;
  contentClassName?: string;
  afterFields?: ReactNode;
  onSubmit: (data: FormData) => Promise<unknown>;
  onClose: () => void;
  errorMessage: (failure: unknown) => string;
  children: ReactNode;
}) {
  const formId = useId();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !pending) onClose();
      }}
    >
      <DialogContent
        hideCloseButton={pending}
        className={cn(
          "max-h-[90dvh] w-[calc(100%_-_2rem)] overflow-y-auto rounded-xl",
          contentClassName,
        )}
      >
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <form
          id={formId}
          noValidate
          className="min-w-0 space-y-4"
          onSubmit={async (event) => {
            event.preventDefault();
            if (pending) return;
            const formEl = event.currentTarget;
            const { firstInvalid, messages } = validateFormControls(formEl);
            if (messages.length > 0) {
              setError(messages.join(" "));
              firstInvalid?.focus();
              return;
            }
            const data = new FormData(formEl);
            setPending(true);
            setError(null);
            try {
              await onSubmit(data);
              onClose();
            } catch (failure) {
              setError(errorMessage(failure));
            } finally {
              setPending(false);
            }
          }}
        >
          <fieldset disabled={pending} className="min-w-0 space-y-4">
            {children}
          </fieldset>
        </form>
        {afterFields}
        {error && <ErrorAlert message={error} />}
        <DialogFooter className="gap-2">
          <Button
            type="button"
            variant="outline"
            disabled={pending}
            onClick={onClose}
          >
            Đóng
          </Button>
          <Button type="submit" form={formId} isLoading={pending}>
            {submitLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

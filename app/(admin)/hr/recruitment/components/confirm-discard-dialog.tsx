"use client";

import { useCallback, useRef, useState } from "react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

export function useConfirmDiscard() {
  const [prompt, setPrompt] = useState<{
    title: string;
    description: string;
    confirmLabel: string;
  } | null>(null);
  const resolver = useRef<((confirmed: boolean) => void) | null>(null);

  const confirmDiscard = useCallback(
    (
      description: string,
      options?: { title?: string; confirmLabel?: string },
    ): Promise<boolean> => {
      return new Promise((resolve) => {
        resolver.current?.(false);
        resolver.current = resolve;
        setPrompt({
          title: options?.title ?? "Discard unsaved changes?",
          description,
          confirmLabel: options?.confirmLabel ?? "Discard",
        });
      });
    },
    [],
  );

  function finish(confirmed: boolean) {
    const resolve = resolver.current;
    resolver.current = null;
    setPrompt(null);
    resolve?.(confirmed);
  }

  const discardDialog = (
    <AlertDialog
      open={Boolean(prompt)}
      onOpenChange={(open) => {
        if (!open) finish(false);
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{prompt?.title}</AlertDialogTitle>
          <AlertDialogDescription>{prompt?.description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel onClick={() => finish(false)}>
            Keep editing
          </AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            onClick={() => finish(true)}
          >
            {prompt?.confirmLabel ?? "Discard"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );

  return { confirmDiscard, discardDialog };
}

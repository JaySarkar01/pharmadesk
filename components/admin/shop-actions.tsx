"use client";

import { useState, useTransition } from "react";
import { Copy, Loader2, MoreHorizontal, Pause, Play, RotateCcw, Trash2 } from "lucide-react";
import {
  reactivateStoreAction,
  resetOwnerPasswordAction,
  softDeleteStoreAction,
  suspendStoreAction,
} from "@/app/admin/actions";
import type { AdminActionResult } from "@/app/admin/actions";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

type ActionType = "suspend" | "reactivate" | "resetPassword" | "softDelete";

const ACTION_CONFIG: Record<
  ActionType,
  {
    title: string;
    description: string;
    confirmLabel: string;
    variant: "default" | "destructive";
  }
> = {
  suspend: {
    title: "Suspend Store",
    description:
      "This store and all its users will lose access immediately. Are you sure?",
    confirmLabel: "Suspend",
    variant: "destructive",
  },
  reactivate: {
    title: "Reactivate Store",
    description: "This will restore access for the store and all its users.",
    confirmLabel: "Reactivate",
    variant: "default",
  },
  resetPassword: {
    title: "Reset Owner Password",
    description:
      "A new temporary password will be generated. The owner will need to log in with it.",
    confirmLabel: "Reset Password",
    variant: "default",
  },
  softDelete: {
    title: "Delete Store",
    description:
      "The store will be suspended and marked as deleted. This cannot be easily undone.",
    confirmLabel: "Delete",
    variant: "destructive",
  },
};

const ACTION_FN: Record<
  ActionType,
  (storeId: string) => Promise<AdminActionResult>
> = {
  suspend: suspendStoreAction,
  reactivate: reactivateStoreAction,
  resetPassword: resetOwnerPasswordAction,
  softDelete: softDeleteStoreAction,
};

export function ShopActions({
  storeId,
  storeName,
  status,
  plan,
}: {
  storeId: string;
  storeName: string;
  status: string;
  plan: string;
}) {
  const [action, setAction] = useState<ActionType | null>(null);
  const [pending, startTransition] = useTransition();
  const [result, setResult] = useState<AdminActionResult | null>(null);
  const [copied, setCopied] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  function handleConfirm() {
    if (!action) return;
    startTransition(async () => {
      const res = await ACTION_FN[action](storeId);
      setResult(res);
    });
  }

  function handleClose() {
    setAction(null);
    setTimeout(() => {
      setResult(null);
      setCopied(false);
    }, 200);
  }

  function handleCopy() {
    if (result?.tempPassword) {
      navigator.clipboard.writeText(result.tempPassword);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  }

  const isDeleted = plan === "deleted";
  const isSuspended = status === "suspended";
  const isActive = status === "active";

  const config = action ? ACTION_CONFIG[action] : null;

  return (
    <>
      {/* Inline action buttons */}
      <div className="flex items-center gap-1">
        {isActive && (
          <Button
            size="sm"
            variant="outline"
            className="h-7 gap-1 text-xs"
            onClick={() => setAction("suspend")}
          >
            <Pause className="size-3" />
            Suspend
          </Button>
        )}
        {isSuspended && !isDeleted && (
          <Button
            size="sm"
            variant="outline"
            className="h-7 gap-1 text-xs"
            onClick={() => setAction("reactivate")}
          >
            <Play className="size-3" />
            Reactivate
          </Button>
        )}

        {/* More actions dropdown via simple toggle */}
        <div className="relative">
          <Button
            size="sm"
            variant="ghost"
            className="h-7 w-7 p-0"
            onClick={() => setMenuOpen((v) => !v)}
          >
            <MoreHorizontal className="size-4" />
          </Button>
          {menuOpen && (
            <>
              {/* Backdrop */}
              <div
                className="fixed inset-0 z-40"
                onClick={() => setMenuOpen(false)}
              />
              <div className="absolute right-0 z-50 mt-1 w-44 rounded-md border bg-background p-1 shadow-md">
                <button
                  className="flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-xs hover:bg-accent"
                  onClick={() => {
                    setMenuOpen(false);
                    setAction("resetPassword");
                  }}
                >
                  <RotateCcw className="size-3" />
                  Reset Owner Password
                </button>
                {!isDeleted && (
                  <button
                    className="flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-xs text-red-600 hover:bg-accent"
                    onClick={() => {
                      setMenuOpen(false);
                      setAction("softDelete");
                    }}
                  >
                    <Trash2 className="size-3" />
                    Soft Delete
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Confirmation dialog */}
      <Dialog open={!!action} onOpenChange={(v) => !v && handleClose()}>
        <DialogContent className="sm:max-w-md">
          {!result && config ? (
            <>
              <DialogHeader>
                <DialogTitle>{config.title}</DialogTitle>
                <DialogDescription>
                  {config.description}
                  <br />
                  <strong>{storeName}</strong>
                </DialogDescription>
              </DialogHeader>
              <DialogFooter className="gap-2 sm:gap-0">
                <Button
                  variant="outline"
                  onClick={handleClose}
                  disabled={pending}
                >
                  Cancel
                </Button>
                <Button
                  variant={config.variant}
                  onClick={handleConfirm}
                  disabled={pending}
                >
                  {pending && (
                    <Loader2 className="mr-1.5 size-3.5 animate-spin" />
                  )}
                  {config.confirmLabel}
                </Button>
              </DialogFooter>
            </>
          ) : result?.ok ? (
            <>
              <DialogHeader>
                <DialogTitle className="text-emerald-600">Success</DialogTitle>
                <DialogDescription>{result.message}</DialogDescription>
              </DialogHeader>
              {result.tempPassword && (
                <div className="rounded-lg border border-dashed p-4">
                  <p className="mb-1 text-xs font-medium text-muted-foreground">
                    New Temporary Password (copy before closing)
                  </p>
                  <div className="flex items-center gap-2">
                    <code className="rounded bg-muted px-2 py-1 text-sm font-semibold">
                      {result.tempPassword}
                    </code>
                    <Button size="icon" variant="ghost" onClick={handleCopy}>
                      <Copy className="size-3.5" />
                    </Button>
                    {copied && (
                      <span className="text-xs text-emerald-600">Copied!</span>
                    )}
                  </div>
                </div>
              )}
              <DialogFooter>
                <Button onClick={handleClose}>Done</Button>
              </DialogFooter>
            </>
          ) : result ? (
            <>
              <DialogHeader>
                <DialogTitle className="text-red-600">Error</DialogTitle>
                <DialogDescription>{result.error}</DialogDescription>
              </DialogHeader>
              <DialogFooter>
                <Button variant="outline" onClick={handleClose}>
                  Close
                </Button>
              </DialogFooter>
            </>
          ) : null}
        </DialogContent>
      </Dialog>
    </>
  );
}

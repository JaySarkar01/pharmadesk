"use client";

import { useState, useTransition } from "react";
import {
  KeyRound,
  Loader2,
  MoreHorizontal,
  Pause,
  Pencil,
  Play,
  Trash2,
} from "lucide-react";
import {
  type AdminActionResult,
  reactivateStoreAction,
  softDeleteStoreAction,
  suspendStoreAction,
} from "@/app/admin/actions";
import { EditStoreDialog } from "@/components/admin/edit-store-dialog";
import { ResetPasswordDialog } from "@/components/admin/reset-password-dialog";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { StoreRow } from "@/lib/admin/queries";

type LifecycleAction = "suspend" | "reactivate" | "softDelete";

const ACTION_CONFIG: Record<
  LifecycleAction,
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
  softDelete: {
    title: "Delete Store",
    description:
      "The store will be suspended and marked as deleted. This cannot be easily undone.",
    confirmLabel: "Delete",
    variant: "destructive",
  },
};

const ACTION_FN: Record<
  LifecycleAction,
  (storeId: string) => Promise<AdminActionResult>
> = {
  suspend: suspendStoreAction,
  reactivate: reactivateStoreAction,
  softDelete: softDeleteStoreAction,
};

export function ShopActions({ store }: { store: StoreRow }) {
  const [editOpen, setEditOpen] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  const [action, setAction] = useState<LifecycleAction | null>(null);
  const [pending, startTransition] = useTransition();
  const [result, setResult] = useState<AdminActionResult | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);

  function handleConfirm() {
    if (!action) return;
    startTransition(async () => {
      const res = await ACTION_FN[action](store.id);
      setResult(res);
    });
  }

  function handleClose() {
    setAction(null);
    setTimeout(() => {
      setResult(null);
    }, 200);
  }

  const isDeleted = store.plan === "deleted";
  const isSuspended = store.status === "suspended";
  const isActive = store.status === "active";
  const config = action ? ACTION_CONFIG[action] : null;

  return (
    <>
      <div className="flex items-center justify-end gap-1">
        <Button
          size="sm"
          variant="outline"
          className="h-7 gap-1 text-xs"
          onClick={() => setEditOpen(true)}
        >
          <Pencil className="size-3" />
          Edit
        </Button>

        <Button
          size="sm"
          variant="outline"
          className="h-7 gap-1 text-xs"
          onClick={() => setResetOpen(true)}
        >
          <KeyRound className="size-3" />
          <span className="hidden sm:inline">Password</span>
        </Button>

        {isActive && (
          <Button
            size="sm"
            variant="outline"
            className="h-7 gap-1 text-xs"
            onClick={() => setAction("suspend")}
          >
            <Pause className="size-3" />
            <span className="hidden lg:inline">Suspend</span>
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
            <span className="hidden lg:inline">Reactivate</span>
          </Button>
        )}

        {!isDeleted && (
          <div className="relative">
            <Button
              size="sm"
              variant="ghost"
              className="h-7 w-7 p-0"
              aria-label="More shop actions"
              onClick={() => setMenuOpen((v) => !v)}
            >
              <MoreHorizontal className="size-4" />
            </Button>
            {menuOpen && (
              <>
                <div
                  className="fixed inset-0 z-40"
                  onClick={() => setMenuOpen(false)}
                />
                <div className="absolute right-0 z-50 mt-1 w-40 rounded-md border bg-background p-1 shadow-md">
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
                </div>
              </>
            )}
          </div>
        )}
      </div>

      <EditStoreDialog
        key={`${store.id}-${store.updated_at}`}
        store={store}
        open={editOpen}
        onOpenChange={setEditOpen}
      />

      <ResetPasswordDialog
        key={`pw-${store.id}-${store.users.length}`}
        store={store}
        open={resetOpen}
        onOpenChange={setResetOpen}
      />

      {/* Lifecycle confirmation dialog */}
      <Dialog open={!!action} onOpenChange={(v) => !v && handleClose()}>
        <DialogContent className="sm:max-w-md">
          {!result && config ? (
            <>
              <DialogHeader>
                <DialogTitle>{config.title}</DialogTitle>
                <DialogDescription>
                  {config.description}
                  <br />
                  <strong>{store.name}</strong>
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

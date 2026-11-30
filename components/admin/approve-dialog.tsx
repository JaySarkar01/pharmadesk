"use client";

import { useState, useTransition } from "react";
import { Copy, Loader2 } from "lucide-react";
import {
  type AdminActionResult,
  approveShopRequestAction,
} from "@/app/admin/actions";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export interface ApproveTarget {
  id: string;
  shopName: string;
  email: string;
}

export function ApproveDialog({
  target,
  onClose,
}: {
  target: ApproveTarget | null;
  onClose: () => void;
}) {
  const [pending, startTransition] = useTransition();
  const [result, setResult] = useState<AdminActionResult | null>(null);
  const [copied, setCopied] = useState(false);

  function handleApprove() {
    if (!target) return;
    startTransition(async () => {
      const res = await approveShopRequestAction(target.id);
      setResult(res);
    });
  }

  function handleCopy() {
    if (result?.tempPassword) {
      navigator.clipboard.writeText(result.tempPassword);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  }

  function handleClose() {
    if (pending) return;
    onClose();
    setTimeout(() => {
      setResult(null);
      setCopied(false);
    }, 200);
  }

  return (
    <Dialog open={!!target} onOpenChange={(v) => !v && handleClose()}>
      <DialogContent className="sm:max-w-md">
        {!result && target ? (
          <>
            <DialogHeader>
              <DialogTitle>Approve Request</DialogTitle>
              <DialogDescription>
                This will create a store, an owner auth account ({target.email}
                ), and a temporary password for{" "}
                <strong>{target.shopName}</strong>.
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
              <Button onClick={handleApprove} disabled={pending}>
                {pending && (
                  <Loader2 className="mr-1.5 size-3.5 animate-spin" />
                )}
                Confirm Approve
              </Button>
            </DialogFooter>
          </>
        ) : result?.ok ? (
          <>
            <DialogHeader>
              <DialogTitle className="text-emerald-600">
                Store Created
              </DialogTitle>
              <DialogDescription>{result.message}</DialogDescription>
            </DialogHeader>
            <div className="rounded-lg border border-dashed p-4">
              <p className="mb-1 text-xs font-medium text-muted-foreground">
                Temporary Password (copy before closing)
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
  );
}

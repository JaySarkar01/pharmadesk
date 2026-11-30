"use client";

import { useState, useTransition } from "react";
import { Loader2 } from "lucide-react";
import {
  type AdminActionResult,
  rejectShopRequestAction,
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
import { Textarea } from "@/components/ui/textarea";

export interface RejectTarget {
  id: string;
  shopName: string;
}

export function RejectDialog({
  target,
  onClose,
}: {
  target: RejectTarget | null;
  onClose: () => void;
}) {
  const [pending, startTransition] = useTransition();
  const [reason, setReason] = useState("");
  const [result, setResult] = useState<AdminActionResult | null>(null);

  function handleReject() {
    if (!target) return;
    startTransition(async () => {
      const res = await rejectShopRequestAction(target.id, reason);
      setResult(res);
    });
  }

  function handleClose() {
    if (pending) return;
    onClose();
    setTimeout(() => {
      setResult(null);
      setReason("");
    }, 200);
  }

  return (
    <Dialog open={!!target} onOpenChange={(v) => !v && handleClose()}>
      <DialogContent className="sm:max-w-md">
        {!result && target ? (
          <>
            <DialogHeader>
              <DialogTitle>Reject Request</DialogTitle>
              <DialogDescription>
                Provide a reason for rejecting{" "}
                <strong>{target.shopName}</strong>.
              </DialogDescription>
            </DialogHeader>
            <Textarea
              placeholder="Rejection reason…"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              rows={3}
            />
            <DialogFooter className="gap-2 sm:gap-0">
              <Button
                variant="outline"
                onClick={handleClose}
                disabled={pending}
              >
                Cancel
              </Button>
              <Button
                variant="destructive"
                onClick={handleReject}
                disabled={pending || reason.trim().length < 3}
              >
                {pending && (
                  <Loader2 className="mr-1.5 size-3.5 animate-spin" />
                )}
                Confirm Reject
              </Button>
            </DialogFooter>
          </>
        ) : result?.ok ? (
          <>
            <DialogHeader>
              <DialogTitle>Rejected</DialogTitle>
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
  );
}

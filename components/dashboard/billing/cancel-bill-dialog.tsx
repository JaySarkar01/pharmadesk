"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, Loader2, XCircle } from "lucide-react";
import { cancelBillAction } from "@/app/dashboard/billing/actions";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export interface CancelBillTarget {
  id: string;
  billNo: string;
}

function CancelBillForm({
  target,
  onClose,
  onCancelled,
}: {
  target: CancelBillTarget;
  onClose: () => void;
  onCancelled?: () => void;
}) {
  const router = useRouter();
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (reason.trim().length < 2) {
      setError("Please provide a short reason for cancelling this bill.");
      return;
    }

    setSubmitting(true);
    const res = await cancelBillAction(target.id, reason);
    setSubmitting(false);

    if (!res.ok) {
      setError(res.error ?? "Failed to cancel bill.");
      return;
    }

    onClose();
    onCancelled?.();
    router.refresh();
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive"
        >
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="space-y-1.5">
        <Label htmlFor="cancel_reason">Cancellation Reason *</Label>
        <Input
          id="cancel_reason"
          autoFocus
          placeholder="e.g., Patient returned items / wrong bill"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />
      </div>

      <DialogFooter>
        <Button
          type="button"
          variant="outline"
          onClick={onClose}
          disabled={submitting}
        >
          Keep Bill
        </Button>
        <Button
          type="submit"
          variant="destructive"
          disabled={submitting}
          className="gap-1.5"
        >
          {submitting ? (
            <Loader2 className="size-3.5 animate-spin" />
          ) : (
            <XCircle className="size-3.5" />
          )}
          Cancel Bill & Restore Stock
        </Button>
      </DialogFooter>
    </form>
  );
}

export function CancelBillDialog({
  target,
  onClose,
  onCancelled,
}: {
  target: CancelBillTarget | null;
  onClose: () => void;
  onCancelled?: () => void;
}) {
  return (
    <Dialog open={Boolean(target)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Cancel Bill {target?.billNo}</DialogTitle>
          <DialogDescription>
            This will mark the bill as cancelled, restore all deducted batch
            stock, and reverse payment / customer ledger entries.
          </DialogDescription>
        </DialogHeader>

        {target && (
          <CancelBillForm
            key={target.id}
            target={target}
            onClose={onClose}
            onCancelled={onCancelled}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

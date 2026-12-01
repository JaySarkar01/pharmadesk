"use client";

import { useState, useTransition } from "react";
import { Check, Copy, KeyRound, Link2, Loader2 } from "lucide-react";
import {
  type AdminActionResult,
  resetStoreUserPasswordAction,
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { StoreRow } from "@/lib/admin/queries";
import { cn } from "@/lib/utils";

type ResetMode = "generate" | "custom" | "recovery_link";

const SELECT_CLS =
  "flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring";

export function ResetPasswordDialog({
  store,
  open,
  onOpenChange,
}: {
  store: StoreRow;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [pending, startTransition] = useTransition();
  const [userId, setUserId] = useState(store.users[0]?.id ?? "");
  const [mode, setMode] = useState<ResetMode>("generate");
  const [customPassword, setCustomPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [clientError, setClientError] = useState<string | null>(null);
  const [result, setResult] = useState<AdminActionResult | null>(null);
  const [copied, setCopied] = useState(false);

  function handleClose() {
    onOpenChange(false);
    setTimeout(() => {
      setResult(null);
      setClientError(null);
      setCustomPassword("");
      setConfirmPassword("");
      setCopied(false);
    }, 150);
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setClientError(null);

    if (!userId) {
      setClientError("No active store user found to reset.");
      return;
    }

    if (mode === "custom") {
      if (customPassword.length < 8) {
        setClientError("New password must be at least 8 characters.");
        return;
      }
      if (customPassword !== confirmPassword) {
        setClientError("Passwords do not match.");
        return;
      }
    }

    startTransition(async () => {
      const res = await resetStoreUserPasswordAction({
        storeId: store.id,
        userId,
        mode,
        customPassword: mode === "custom" ? customPassword : undefined,
      });
      if (!res.ok) {
        setClientError(res.error ?? "Password reset failed.");
        return;
      }
      setResult(res);
    });
  }

  function handleCopy(text: string) {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  const copyPayload = result?.tempPassword ?? result?.resetLink ?? "";

  return (
    <Dialog open={open} onOpenChange={(v) => !v && handleClose()}>
      <DialogContent className="sm:max-w-md">
        {!result ? (
          <form onSubmit={handleSubmit} className="space-y-4">
            <DialogHeader>
              <DialogTitle>Reset Store Password</DialogTitle>
              <DialogDescription>
                Reset login password for an owner or staff member of{" "}
                <span className="font-medium text-foreground">{store.name}</span>.
              </DialogDescription>
            </DialogHeader>

            {clientError && (
              <div
                role="alert"
                className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
              >
                {clientError}
              </div>
            )}

            {store.users.length === 0 ? (
              <p className="rounded-md border border-dashed p-4 text-center text-sm text-muted-foreground">
                No user profiles are linked to this store yet.
              </p>
            ) : (
              <>
                <div className="space-y-1.5">
                  <Label htmlFor={`reset-user-${store.id}`}>Store User</Label>
                  <select
                    id={`reset-user-${store.id}`}
                    value={userId}
                    onChange={(e) => setUserId(e.target.value)}
                    className={SELECT_CLS}
                  >
                    {store.users.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.full_name} ({u.role}) {u.email ? `- ${u.email}` : ""}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-2">
                  <Label>Reset Method</Label>
                  <div className="grid grid-cols-1 gap-2">
                    {(
                      [
                        {
                          value: "generate",
                          label: "Auto-generate temporary password",
                          desc: "Sets a strong random password immediately.",
                        },
                        {
                          value: "custom",
                          label: "Set custom password",
                          desc: "Enter a specific password manually (min 8 chars).",
                        },
                        {
                          value: "recovery_link",
                          label: "Generate one-time reset link",
                          desc: "Creates a secure recovery URL to share with the user.",
                        },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => {
                          setMode(opt.value);
                          setClientError(null);
                        }}
                        className={cn(
                          "rounded-md border px-3 py-2 text-left transition-colors",
                          mode === opt.value
                            ? "border-emerald-600 bg-emerald-50/70"
                            : "hover:bg-accent/50"
                        )}
                      >
                        <div className="text-sm font-medium">{opt.label}</div>
                        <div className="text-xs text-muted-foreground">
                          {opt.desc}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>

                {mode === "custom" && (
                  <div className="space-y-3 rounded-md border bg-muted/30 p-3">
                    <div className="space-y-1">
                      <Label htmlFor={`custom-pw-${store.id}`}>
                        New Password
                      </Label>
                      <Input
                        id={`custom-pw-${store.id}`}
                        type="password"
                        autoComplete="new-password"
                        placeholder="Minimum 8 characters"
                        value={customPassword}
                        onChange={(e) => setCustomPassword(e.target.value)}
                        required
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor={`confirm-pw-${store.id}`}>
                        Confirm Password
                      </Label>
                      <Input
                        id={`confirm-pw-${store.id}`}
                        type="password"
                        autoComplete="new-password"
                        placeholder="Re-enter password"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        required
                      />
                    </div>
                  </div>
                )}
              </>
            )}

            <DialogFooter className="gap-2 sm:gap-0">
              <Button
                type="button"
                variant="outline"
                onClick={handleClose}
                disabled={pending}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={pending || store.users.length === 0}
              >
                {pending ? (
                  <Loader2 className="mr-1.5 size-4 animate-spin" />
                ) : mode === "recovery_link" ? (
                  <Link2 className="mr-1.5 size-4" />
                ) : (
                  <KeyRound className="mr-1.5 size-4" />
                )}
                {mode === "recovery_link" ? "Generate Link" : "Reset Password"}
              </Button>
            </DialogFooter>
          </form>
        ) : (
          <div className="space-y-4">
            <DialogHeader>
              <DialogTitle className="text-emerald-600">
                Password Action Complete
              </DialogTitle>
              <DialogDescription>{result.message}</DialogDescription>
            </DialogHeader>

            {copyPayload && (
              <div className="rounded-lg border border-dashed p-3.5">
                <p className="mb-1.5 text-xs font-medium text-muted-foreground">
                  {result.tempPassword
                    ? "New Temporary Password (copy before closing)"
                    : "One-Time Password Reset Link (copy and share)"}
                </p>
                <div className="flex items-center gap-2">
                  <code className="max-w-full flex-1 overflow-x-auto rounded bg-muted px-2 py-1.5 text-xs font-semibold break-all">
                    {copyPayload}
                  </code>
                  <Button
                    type="button"
                    size="icon"
                    variant="outline"
                    onClick={() => handleCopy(copyPayload)}
                    aria-label="Copy credential"
                  >
                    {copied ? (
                      <Check className="size-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="size-3.5" />
                    )}
                  </Button>
                </div>
              </div>
            )}

            <DialogFooter>
              <Button type="button" onClick={handleClose}>
                Done
              </Button>
            </DialogFooter>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

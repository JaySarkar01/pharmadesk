"use client";

import { useState } from "react";
import Link from "next/link";
import { BookOpen, Loader2, Pencil, Trash2 } from "lucide-react";
import { deletePartyAction } from "@/app/dashboard/parties/actions";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  describeSignedBalance,
  formatInr,
} from "@/lib/dashboard/ledger-utils";
import type { PartyWithBalance } from "@/lib/dashboard/party-queries";
import { cn } from "@/lib/utils";
import type { PartyType, UserRole } from "@/types";

export function PartiesTable({
  partyType,
  parties,
  role,
  searchQuery,
}: {
  partyType: PartyType;
  parties: PartyWithBalance[];
  role: UserRole;
  searchQuery?: string;
}) {
  const label = partyType === "supplier" ? "Supplier" : "Customer";
  const basePath =
    partyType === "supplier" ? "/dashboard/suppliers" : "/dashboard/customers";
  const canEdit =
    partyType === "supplier"
      ? role === "owner" || role === "pharmacist"
      : true;
  const canDelete = role === "owner";

  const [deleteTarget, setDeleteTarget] = useState<PartyWithBalance | null>(
    null
  );
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    setError(null);
    const res = await deletePartyAction(partyType, deleteTarget.id);
    setDeleting(false);

    if (!res.ok) {
      setError(res.error ?? `Failed to delete ${label.toLowerCase()}.`);
      return;
    }

    setDeleteTarget(null);
  }

  if (parties.length === 0) {
    return (
      <div className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
        No {label.toLowerCase()}s found
        {searchQuery ? ` matching "${searchQuery}"` : ""}.
        {canEdit && !searchQuery && (
          <div className="mt-3">
            <Link
              href={`${basePath}/new`}
              className={cn(
                buttonVariants({ variant: "default", size: "sm" }),
                "bg-emerald-600 text-white hover:bg-emerald-700"
              )}
            >
              Add your first {label.toLowerCase()}
            </Link>
          </div>
        )}
      </div>
    );
  }

  return (
    <>
      <div className="rounded-lg border bg-background">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{label} Name</TableHead>
              <TableHead>Mobile</TableHead>
              <TableHead className="hidden md:table-cell">GSTIN</TableHead>
              <TableHead className="hidden lg:table-cell">Address</TableHead>
              <TableHead className="text-right">Net Balance</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {parties.map((p) => {
              const bal = describeSignedBalance(
                p.balance.closingSigned,
                partyType
              );
              return (
                <TableRow
                  key={p.id}
                  className={!p.is_active ? "opacity-55" : ""}
                >
                  <TableCell>
                    <Link
                      href={`${basePath}/${p.id}`}
                      className="font-medium text-foreground hover:text-emerald-700 hover:underline"
                    >
                      {p.name}
                    </Link>
                  </TableCell>
                  <TableCell className="text-xs font-mono">
                    {p.mobile || "—"}
                  </TableCell>
                  <TableCell className="hidden text-xs font-mono md:table-cell">
                    {p.gstin || "—"}
                  </TableCell>
                  <TableCell className="hidden max-w-xs truncate text-xs text-muted-foreground lg:table-cell">
                    {p.address || "—"}
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex items-center justify-end gap-1.5">
                      <span className="text-xs font-semibold tabular-nums">
                        {formatInr(bal.amount)}
                      </span>
                      <Badge
                        variant="secondary"
                        className={cn(
                          "text-[10px]",
                          bal.type === "settled"
                            ? "bg-muted text-muted-foreground"
                            : bal.type === "credit"
                              ? partyType === "supplier"
                                ? "bg-amber-100 text-amber-800"
                                : "bg-emerald-100 text-emerald-800"
                              : partyType === "supplier"
                                ? "bg-emerald-100 text-emerald-800"
                                : "bg-red-100 text-red-800"
                        )}
                      >
                        {bal.label}
                      </Badge>
                    </div>
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex items-center justify-end gap-1">
                      <Link
                        href={`${basePath}/${p.id}`}
                        className={cn(
                          buttonVariants({ variant: "outline", size: "sm" }),
                          "h-7 gap-1 px-2 text-xs"
                        )}
                      >
                        <BookOpen className="size-3" />
                        Ledger
                      </Link>
                      {canEdit && (
                        <Link
                          href={`${basePath}/${p.id}/edit`}
                          className={cn(
                            buttonVariants({ variant: "ghost", size: "icon-sm" })
                          )}
                          title={`Edit ${p.name}`}
                        >
                          <Pencil className="size-3.5" />
                          <span className="sr-only">Edit</span>
                        </Link>
                      )}
                      {canDelete && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          className="text-destructive hover:text-destructive"
                          onClick={() => {
                            setError(null);
                            setDeleteTarget(p);
                          }}
                          title={`Delete ${p.name}`}
                        >
                          <Trash2 className="size-3.5" />
                          <span className="sr-only">Delete</span>
                        </Button>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>

      <Dialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete {label}</DialogTitle>
            <DialogDescription>
              Are you sure you want to delete{" "}
              <span className="font-semibold text-foreground">
                {deleteTarget?.name}
              </span>{" "}
              and all of their ledger history? This cannot be undone.
            </DialogDescription>
          </DialogHeader>
          {error && (
            <p className="text-xs text-destructive" role="alert">
              {error}
            </p>
          )}
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setDeleteTarget(null)}
              disabled={deleting}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={handleConfirmDelete}
              disabled={deleting}
              className="gap-1.5"
            >
              {deleting && <Loader2 className="size-3.5 animate-spin" />}
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

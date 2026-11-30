"use client";

import { useState } from "react";
import Link from "next/link";
import { Loader2, Pencil, Trash2 } from "lucide-react";
import { deleteProductAction } from "@/app/dashboard/products/actions";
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
import { cn } from "@/lib/utils";
import type { Product, UserRole } from "@/types";

const SCHEDULE_STYLES: Record<string, string> = {
  OTC: "bg-emerald-100 text-emerald-800",
  H: "bg-amber-100 text-amber-800",
  H1: "bg-orange-100 text-orange-800",
  X: "bg-red-100 text-red-800",
};

export function ProductsTable({
  products,
  role,
  searchQuery,
}: {
  products: Product[];
  role: UserRole;
  searchQuery?: string;
}) {
  const canEdit = role === "owner" || role === "pharmacist";
  const canDelete = role === "owner";

  const [deleteTarget, setDeleteTarget] = useState<Product | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    setError(null);

    const res = await deleteProductAction(deleteTarget.id);
    setDeleting(false);

    if (!res.ok) {
      setError(res.error ?? "Failed to delete product.");
      return;
    }

    setDeleteTarget(null);
  }

  if (products.length === 0) {
    return (
      <div className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
        No medicines found{searchQuery ? ` matching "${searchQuery}"` : ""}.
        {canEdit && !searchQuery && (
          <div className="mt-3">
            <Link
              href="/dashboard/products/new"
              className={cn(
                buttonVariants({ variant: "default", size: "sm" }),
                "bg-emerald-600 text-white hover:bg-emerald-700"
              )}
            >
              Add your first medicine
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
              <TableHead>Medicine Name</TableHead>
              <TableHead className="hidden md:table-cell">
                Salt / Composition
              </TableHead>
              <TableHead className="hidden lg:table-cell">HSN</TableHead>
              <TableHead>GST</TableHead>
              <TableHead>Pack</TableHead>
              <TableHead className="hidden sm:table-cell">Rack</TableHead>
              <TableHead>Schedule</TableHead>
              <TableHead className="hidden sm:table-cell text-right">
                Reorder
              </TableHead>
              {(canEdit || canDelete) && (
                <TableHead className="text-right">Actions</TableHead>
              )}
            </TableRow>
          </TableHeader>
          <TableBody>
            {products.map((p) => (
              <TableRow key={p.id} className={!p.is_active ? "opacity-55" : ""}>
                <TableCell>
                  <div className="font-medium text-foreground">{p.name}</div>
                  {p.company && (
                    <div className="text-xs text-muted-foreground">
                      {p.company}
                    </div>
                  )}
                </TableCell>
                <TableCell className="hidden max-w-xs truncate text-xs text-muted-foreground md:table-cell">
                  {p.composition || "—"}
                </TableCell>
                <TableCell className="hidden font-mono text-xs lg:table-cell">
                  {p.hsn_code || "—"}
                </TableCell>
                <TableCell className="text-xs">{Number(p.gst_percent)}%</TableCell>
                <TableCell className="text-xs whitespace-nowrap">
                  {p.pack_size} {p.unit}
                </TableCell>
                <TableCell className="hidden font-mono text-xs sm:table-cell">
                  {p.rack || "—"}
                </TableCell>
                <TableCell>
                  <Badge
                    variant="secondary"
                    className={cn("text-xs", SCHEDULE_STYLES[p.schedule] ?? "")}
                  >
                    {p.schedule}
                  </Badge>
                </TableCell>
                <TableCell className="hidden text-right text-xs sm:table-cell">
                  {p.reorder_level}
                </TableCell>
                {(canEdit || canDelete) && (
                  <TableCell className="text-right">
                    <div className="flex items-center justify-end gap-1">
                      {canEdit && (
                        <Link
                          href={`/dashboard/products/${p.id}/edit`}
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
                )}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <Dialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete Medicine</DialogTitle>
            <DialogDescription>
              Are you sure you want to delete{" "}
              <span className="font-semibold text-foreground">
                {deleteTarget?.name}
              </span>
              ? This cannot be undone.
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

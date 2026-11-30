"use client";

import { useState } from "react";
import Link from "next/link";
import { Loader2, Pencil, Trash2 } from "lucide-react";
import { deleteDoctorAction } from "@/app/dashboard/doctors/actions";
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
import type { Doctor, UserRole } from "@/types";

export function DoctorsTable({
  doctors,
  role,
  searchQuery,
}: {
  doctors: Doctor[];
  role: UserRole;
  searchQuery?: string;
}) {
  const canDelete = role === "owner";

  const [deleteTarget, setDeleteTarget] = useState<Doctor | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    setError(null);
    const res = await deleteDoctorAction(deleteTarget.id);
    setDeleting(false);

    if (!res.ok) {
      setError(res.error ?? "Failed to delete doctor.");
      return;
    }
    setDeleteTarget(null);
  }

  if (doctors.length === 0) {
    return (
      <div className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
        No doctors found{searchQuery ? ` matching "${searchQuery}"` : ""}.
        {!searchQuery && (
          <div className="mt-3">
            <Link
              href="/dashboard/doctors/new"
              className={cn(
                buttonVariants({ variant: "default", size: "sm" }),
                "bg-emerald-600 text-white hover:bg-emerald-700"
              )}
            >
              Add your first doctor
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
              <TableHead>Doctor Name</TableHead>
              <TableHead>Reg. No</TableHead>
              <TableHead className="hidden md:table-cell">
                Specialization
              </TableHead>
              <TableHead className="hidden sm:table-cell">
                Clinic / Hospital
              </TableHead>
              <TableHead>Mobile</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {doctors.map((d) => (
              <TableRow key={d.id} className={!d.is_active ? "opacity-55" : ""}>
                <TableCell className="font-medium">{d.name}</TableCell>
                <TableCell className="font-mono text-xs">
                  {d.registration_no ? (
                    <Badge variant="outline" className="font-mono text-xs">
                      {d.registration_no}
                    </Badge>
                  ) : (
                    "—"
                  )}
                </TableCell>
                <TableCell className="hidden text-xs text-muted-foreground md:table-cell">
                  {d.specialization || "—"}
                </TableCell>
                <TableCell className="hidden text-xs sm:table-cell">
                  {d.clinic_name || "—"}
                </TableCell>
                <TableCell className="font-mono text-xs">
                  {d.mobile || "—"}
                </TableCell>
                <TableCell className="text-right">
                  <div className="flex items-center justify-end gap-1">
                    <Link
                      href={`/dashboard/doctors/${d.id}/edit`}
                      className={cn(
                        buttonVariants({ variant: "ghost", size: "icon-sm" })
                      )}
                      title={`Edit ${d.name}`}
                    >
                      <Pencil className="size-3.5" />
                      <span className="sr-only">Edit</span>
                    </Link>
                    {canDelete && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        className="text-destructive hover:text-destructive"
                        onClick={() => {
                          setError(null);
                          setDeleteTarget(d);
                        }}
                        title={`Delete ${d.name}`}
                      >
                        <Trash2 className="size-3.5" />
                        <span className="sr-only">Delete</span>
                      </Button>
                    )}
                  </div>
                </TableCell>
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
            <DialogTitle>Delete Doctor</DialogTitle>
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

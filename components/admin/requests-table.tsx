"use client";

import { useState } from "react";
import { CheckCircle, XCircle } from "lucide-react";
import { ApproveDialog } from "@/components/admin/approve-dialog";
import { RejectDialog } from "@/components/admin/reject-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { ShopRequestRow } from "@/lib/admin/queries";

const STATUS_COLORS: Record<string, string> = {
  pending: "bg-amber-100 text-amber-800",
  approved: "bg-emerald-100 text-emerald-800",
  rejected: "bg-red-100 text-red-800",
};

export function RequestsTable({
  requests,
  currentStatus,
}: {
  requests: ShopRequestRow[];
  currentStatus: string;
}) {
  const [approveTarget, setApproveTarget] = useState<{
    id: string;
    shopName: string;
    email: string;
  } | null>(null);

  const [rejectTarget, setRejectTarget] = useState<{
    id: string;
    shopName: string;
  } | null>(null);

  return (
    <>
      {requests.length === 0 ? (
        <div className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
          No requests found
          {currentStatus !== "all" ? ` with status "${currentStatus}"` : ""}.
        </div>
      ) : (
        <div className="rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Shop Name</TableHead>
                <TableHead>Owner</TableHead>
                <TableHead className="hidden md:table-cell">Email</TableHead>
                <TableHead className="hidden lg:table-cell">City</TableHead>
                <TableHead className="hidden lg:table-cell">
                  Drug License
                </TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="hidden sm:table-cell">Submitted</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {requests.map((req) => (
                <TableRow key={req.id}>
                  <TableCell className="font-medium">{req.shop_name}</TableCell>
                  <TableCell>{req.owner_name}</TableCell>
                  <TableCell className="hidden text-xs md:table-cell">
                    {req.email}
                  </TableCell>
                  <TableCell className="hidden text-xs lg:table-cell">
                    {req.city}, {req.state}
                  </TableCell>
                  <TableCell className="hidden font-mono text-xs lg:table-cell">
                    {req.drug_license_no}
                  </TableCell>
                  <TableCell>
                    <Badge
                      variant="secondary"
                      className={`text-xs ${STATUS_COLORS[req.status] ?? ""}`}
                    >
                      {req.status}
                    </Badge>
                  </TableCell>
                  <TableCell className="hidden text-xs text-muted-foreground sm:table-cell">
                    {new Date(req.created_at).toLocaleDateString("en-IN", {
                      day: "2-digit",
                      month: "short",
                      year: "numeric",
                    })}
                  </TableCell>
                  <TableCell className="text-right">
                    {req.status === "pending" ? (
                      <div className="flex items-center justify-end gap-1.5">
                        <Button
                          size="sm"
                          variant="default"
                          className="gap-1"
                          onClick={() =>
                            setApproveTarget({
                              id: req.id,
                              shopName: req.shop_name,
                              email: req.email,
                            })
                          }
                        >
                          <CheckCircle className="size-3.5" />
                          Approve
                        </Button>
                        <Button
                          size="sm"
                          variant="destructive"
                          className="gap-1"
                          onClick={() =>
                            setRejectTarget({
                              id: req.id,
                              shopName: req.shop_name,
                            })
                          }
                        >
                          <XCircle className="size-3.5" />
                          Reject
                        </Button>
                      </div>
                    ) : req.status === "rejected" && req.reject_reason ? (
                      <span
                        className="text-xs text-muted-foreground"
                        title={req.reject_reason}
                      >
                        {req.reject_reason.length > 30
                          ? `${req.reject_reason.slice(0, 30)}…`
                          : req.reject_reason}
                      </span>
                    ) : (
                      <span className="text-xs text-muted-foreground">—</span>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      {/* Controlled dialogs live outside table rows so revalidatePath does not unmount them */}
      <ApproveDialog
        target={approveTarget}
        onClose={() => setApproveTarget(null)}
      />
      <RejectDialog
        target={rejectTarget}
        onClose={() => setRejectTarget(null)}
      />
    </>
  );
}

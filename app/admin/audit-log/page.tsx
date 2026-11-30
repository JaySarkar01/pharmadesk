import { Suspense } from "react";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { getAuditLogs } from "@/lib/admin/queries";

export const metadata = { title: "Audit Log" };

async function AuditLogContent() {
  const logs = await getAuditLogs(200);

  if (logs.length === 0) {
    return (
      <div className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
        No audit log entries yet.
      </div>
    );
  }

  return (
    <div className="rounded-lg border">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Time</TableHead>
            <TableHead>Actor</TableHead>
            <TableHead>Action</TableHead>
            <TableHead className="hidden md:table-cell">Target</TableHead>
            <TableHead className="hidden lg:table-cell">Details</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {logs.map((log) => (
            <TableRow key={log.id}>
              <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                {new Date(log.created_at).toLocaleString("en-IN", {
                  day: "2-digit",
                  month: "short",
                  year: "numeric",
                  hour: "2-digit",
                  minute: "2-digit",
                  hour12: true,
                })}
              </TableCell>
              <TableCell className="text-xs">
                {log.actor_email ?? "system"}
              </TableCell>
              <TableCell>
                <Badge variant="outline" className="font-mono text-xs">
                  {log.action}
                </Badge>
              </TableCell>
              <TableCell className="hidden text-xs md:table-cell">
                {log.target_type}
                {log.target_id && (
                  <span className="ml-1 font-mono text-muted-foreground">
                    {log.target_id.slice(0, 8)}…
                  </span>
                )}
              </TableCell>
              <TableCell className="hidden max-w-xs truncate text-xs text-muted-foreground lg:table-cell">
                {log.metadata && Object.keys(log.metadata).length > 0
                  ? JSON.stringify(log.metadata)
                  : "—"}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

export default function AdminAuditLogPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Audit Log</h1>
        <p className="text-sm text-muted-foreground">
          All admin actions recorded for compliance and debugging.
        </p>
      </div>

      <Suspense
        fallback={
          <div className="h-48 animate-pulse rounded-lg border bg-muted/40" />
        }
      >
        <AuditLogContent />
      </Suspense>
    </div>
  );
}

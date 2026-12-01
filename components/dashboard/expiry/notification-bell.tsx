"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Bell,
  CheckCheck,
  Clock,
  Loader2,
  Play,
  Skull,
} from "lucide-react";
import {
  markAllExpiryAlertsReadAction,
  markExpiryAlertReadAction,
  runExpiryAlertsNowAction,
} from "@/app/dashboard/expiry/actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { HeaderAlertSummary } from "@/lib/dashboard/expiry-queries";
import { formatInr } from "@/lib/dashboard/ledger-utils";
import { cn } from "@/lib/utils";
import type { ExpiryAlertTier } from "@/types";

const TIER_BADGE: Record<ExpiryAlertTier, { label: string; cls: string }> = {
  expired: { label: "Expired", cls: "bg-red-100 text-red-800" },
  "30d": { label: "≤ 30d", cls: "bg-orange-100 text-orange-800" },
  "60d": { label: "≤ 60d", cls: "bg-amber-100 text-amber-800" },
  "90d": { label: "≤ 90d", cls: "bg-blue-100 text-blue-800" },
};

export function NotificationBell({
  initialSummary,
}: {
  initialSummary: HeaderAlertSummary;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [running, setRunning] = useState(false);
  const [markingAll, setMarkingAll] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function onDocClick(e: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, [open]);

  async function handleRunNow() {
    setRunning(true);
    setStatusMsg(null);
    const res = await runExpiryAlertsNowAction();
    setRunning(false);
    setStatusMsg(
      res.ok
        ? (res.message ?? "Alerts refreshed.")
        : (res.error ?? "Run failed.")
    );
    router.refresh();
  }

  async function handleMarkAllRead() {
    setMarkingAll(true);
    await markAllExpiryAlertsReadAction();
    setMarkingAll(false);
    router.refresh();
  }

  async function handleAlertClick(alertId: string, isRead: boolean) {
    if (!isRead) {
      await markExpiryAlertReadAction(alertId);
    }
    setOpen(false);
    router.push("/dashboard/expiry");
    router.refresh();
  }

  const unread = initialSummary.unreadCount;

  return (
    <div ref={containerRef} className="relative">
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        className="relative"
        onClick={() => setOpen((v) => !v)}
        aria-label={`Expiry alerts (${unread} unread)`}
      >
        <Bell className="size-4 text-foreground" />
        {unread > 0 && (
          <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold text-white tabular-nums">
            {unread > 99 ? "99+" : unread}
          </span>
        )}
      </Button>

      {open && (
        <div className="absolute right-0 z-50 mt-2 w-80 sm:w-96 rounded-lg border bg-popover shadow-xl">
          <div className="flex items-center justify-between gap-2 border-b px-3.5 py-2.5">
            <div>
              <p className="text-xs font-semibold text-foreground">
                Expiry Alerts
              </p>
              <p className="text-[11px] text-muted-foreground">
                {unread} unread · {initialSummary.openCount} open
              </p>
            </div>

            <div className="flex items-center gap-1.5">
              <Button
                type="button"
                size="xs"
                variant="outline"
                disabled={running}
                onClick={() => void handleRunNow()}
                className="h-7 gap-1 text-[11px]"
                title="Run daily expiry check now"
              >
                {running ? (
                  <Loader2 className="size-3 animate-spin" />
                ) : (
                  <Play className="size-3" />
                )}
                Run now
              </Button>
              {unread > 0 && (
                <Button
                  type="button"
                  size="xs"
                  variant="ghost"
                  disabled={markingAll}
                  onClick={() => void handleMarkAllRead()}
                  className="h-7 gap-1 text-[11px]"
                  title="Mark all as read"
                >
                  <CheckCheck className="size-3" />
                  Read all
                </Button>
              )}
            </div>
          </div>

          {statusMsg && (
            <div className="border-b bg-emerald-50 px-3.5 py-1.5 text-[11px] text-emerald-900">
              {statusMsg}
            </div>
          )}

          <div className="max-h-80 overflow-y-auto divide-y divide-border/60">
            {initialSummary.alerts.length === 0 ? (
              <div className="p-6 text-center text-xs text-muted-foreground">
                No active expiry alerts. Click <strong>Run now</strong> to scan
                current batches.
              </div>
            ) : (
              initialSummary.alerts.map((a) => {
                const badge = TIER_BADGE[a.alert_tier];
                return (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => void handleAlertClick(a.id, a.is_read)}
                    className={cn(
                      "flex w-full items-start gap-2.5 px-3.5 py-2.5 text-left text-xs transition-colors hover:bg-accent",
                      !a.is_read && "bg-amber-50/40"
                    )}
                  >
                    <span className="mt-0.5 shrink-0">
                      {a.alert_tier === "expired" ? (
                        <Skull className="size-3.5 text-red-600" />
                      ) : (
                        <Clock className="size-3.5 text-amber-600" />
                      )}
                    </span>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={cn(
                            "truncate text-foreground",
                            !a.is_read ? "font-semibold" : "font-medium"
                          )}
                        >
                          {a.product_name}
                        </span>
                        <Badge
                          variant="secondary"
                          className={cn("shrink-0 px-1.5 py-0 text-[10px]", badge.cls)}
                        >
                          {badge.label}
                        </Badge>
                      </div>
                      <p className="mt-0.5 text-[11px] text-muted-foreground tabular-nums">
                        Batch <span className="font-mono">{a.batch_no}</span> ·
                        Exp {a.expiry_date.slice(0, 7)} · {a.qty_available}u (
                        {formatInr(a.value_cost)})
                      </p>
                    </div>

                    {!a.is_read && (
                      <span
                        className="mt-1.5 size-2 shrink-0 rounded-full bg-red-600"
                        aria-label="Unread alert"
                      />
                    )}
                  </button>
                );
              })
            )}
          </div>

          <div className="border-t bg-muted/30 px-3.5 py-2 text-center">
            <Link
              href="/dashboard/expiry"
              onClick={() => setOpen(false)}
              className="text-xs font-medium text-emerald-700 hover:underline"
            >
              Open Expiry &amp; Returns Center →
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}

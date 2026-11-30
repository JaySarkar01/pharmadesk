import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const HERO_HIGHLIGHTS = [
  "Strict FEFO batch selection",
  "Strip-to-tablet conversion",
  "GSTR-1 & GSTR-3B ready",
];

const SAMPLE_BILL_ITEMS = [
  {
    name: "Dolo 650mg Tablet",
    batch: "DL2408A • Exp 09/2027",
    qty: "2 Strips (30 Tabs)",
    gst: "12% GST",
    amount: "₹67.80",
  },
  {
    name: "Augmentin 625 Duo",
    batch: "AG912C • Exp 04/2027",
    qty: "1 Strip (10 Tabs)",
    gst: "12% GST",
    amount: "₹223.40",
  },
  {
    name: "Pan-D Capsule PR",
    batch: "PD441B • Exp 11/2027",
    qty: "6 Loose Caps",
    gst: "12% GST",
    amount: "₹79.60",
  },
];

export function Hero() {
  return (
    <section className="relative overflow-hidden border-b border-border/60 bg-gradient-to-b from-emerald-50/70 via-background to-background dark:from-emerald-950/20">
      <div className="mx-auto grid max-w-6xl gap-12 px-4 py-16 sm:px-6 md:py-24 lg:grid-cols-12 lg:items-center">
        <div className="space-y-6 lg:col-span-6">
          <Badge
            variant="secondary"
            className="gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
          >
            <Sparkles className="size-3.5" />
            Built for Indian Medical Stores
          </Badge>

          <h1 className="text-3xl font-bold tracking-tight text-foreground sm:text-5xl sm:leading-[1.12]">
            Fast Pharmacy Billing &amp;{" "}
            <span className="text-emerald-600 dark:text-emerald-400">
              FEFO Batch Control
            </span>
          </h1>

          <p className="max-w-xl text-base leading-relaxed text-muted-foreground sm:text-lg">
            PharmaDesk is a multi-tenant Pharmacy ERP for Indian chemists.
            Bill strips or loose tablets in seconds, block expired batches
            automatically, surface generic alternatives, and export GST reports
            without spreadsheet headaches.
          </p>

          <div className="flex flex-col gap-3 pt-1 sm:flex-row sm:items-center">
            <Link
              href="/request-access"
              className={cn(
                buttonVariants({ variant: "default", size: "lg" }),
                "h-11 gap-2 bg-emerald-600 px-6 text-base text-white shadow-sm hover:bg-emerald-700"
              )}
            >
              Request Access
              <ArrowRight className="size-4" />
            </Link>
            <Link
              href="/login"
              className={cn(
                buttonVariants({ variant: "outline", size: "lg" }),
                "h-11 px-6 text-base"
              )}
            >
              Login to Store
            </Link>
          </div>

          <ul className="flex flex-wrap gap-x-5 gap-y-2 pt-2 text-sm text-muted-foreground">
            {HERO_HIGHLIGHTS.map((item) => (
              <li key={item} className="flex items-center gap-1.5">
                <CheckCircle2 className="size-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="lg:col-span-6">
          <div className="rounded-2xl border border-border bg-card p-5 shadow-lg sm:p-6">
            <div className="flex items-center justify-between border-b border-border pb-4">
              <div>
                <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                  Counter POS • FEFO Auto-Selected
                </p>
                <p className="mt-0.5 text-sm font-semibold text-foreground">
                  Invoice #INV-2026-0842
                </p>
              </div>
              <Badge className="gap-1 bg-emerald-600/10 text-emerald-700 hover:bg-emerald-600/10 dark:text-emerald-300">
                <ShieldCheck className="size-3.5" />
                0 Expired Batches
              </Badge>
            </div>

            <div className="mt-4 space-y-3">
              {SAMPLE_BILL_ITEMS.map((item) => (
                <div
                  key={item.name}
                  className="flex items-start justify-between gap-4 rounded-xl border border-border/70 bg-muted/30 p-3"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-foreground">
                      {item.name}
                    </p>
                    <p className="mt-0.5 font-mono text-xs text-muted-foreground">
                      {item.batch}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="text-sm font-semibold text-foreground">
                      {item.amount}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {item.qty} • {item.gst}
                    </p>
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-4 flex items-center justify-between rounded-xl bg-emerald-600/8 px-4 py-3 text-sm">
              <div>
                <p className="text-xs text-muted-foreground">
                  CGST (6%) + SGST (6%) Included
                </p>
                <p className="font-semibold text-foreground">Net Payable</p>
              </div>
              <p className="font-mono text-xl font-bold text-emerald-700 dark:text-emerald-400">
                ₹370.80
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

import Link from "next/link";
import { Pill } from "lucide-react";
import { Separator } from "@/components/ui/separator";
import { SITE_CONFIG } from "@/lib/constants";

export function Footer() {
  return (
    <footer className="mt-auto border-t border-border bg-muted/20">
      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
        <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-3 sm:col-span-2">
            <Link
              href="/"
              className="flex items-center gap-2 font-semibold text-foreground"
            >
              <span className="flex size-8 items-center justify-center rounded-lg bg-emerald-600 text-white">
                <Pill className="size-4" />
              </span>
              <span>{SITE_CONFIG.name}</span>
            </Link>
            <p className="max-w-md text-sm leading-relaxed text-muted-foreground">
              Multi-tenant Pharmacy ERP built for Indian medical stores.
              Batch-accurate inventory, FEFO billing, and GST-ready reporting.
            </p>
          </div>

          <div>
            <p className="text-sm font-semibold text-foreground">Product</p>
            <ul className="mt-3 space-y-2 text-sm text-muted-foreground">
              <li>
                <a href="#features" className="hover:text-foreground">
                  Features
                </a>
              </li>
              <li>
                <a href="#how-it-works" className="hover:text-foreground">
                  How It Works
                </a>
              </li>
              <li>
                <a href="#faq" className="hover:text-foreground">
                  FAQ
                </a>
              </li>
            </ul>
          </div>

          <div>
            <p className="text-sm font-semibold text-foreground">Portals</p>
            <ul className="mt-3 space-y-2 text-sm text-muted-foreground">
              <li>
                <Link href="/request-access" className="hover:text-foreground">
                  Request Access
                </Link>
              </li>
              <li>
                <Link href="/login" className="hover:text-foreground">
                  Store Login
                </Link>
              </li>
              <li>
                <Link href="/admin/login" className="hover:text-foreground">
                  Admin Login
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <Separator className="my-8" />

        <div className="flex flex-col items-start justify-between gap-3 text-xs text-muted-foreground sm:flex-row sm:items-center">
          <p>
            &copy; 2026 {SITE_CONFIG.name}. All rights
            reserved.
          </p>
          <p>Built for Indian Pharmacies &amp; Medical Stores</p>
        </div>
      </div>
    </footer>
  );
}

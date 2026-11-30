"use client";

import { useState } from "react";
import Link from "next/link";
import { Menu, Pill, X } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { LANDING_NAV_LINKS, SITE_CONFIG } from "@/lib/constants";
import { cn } from "@/lib/utils";

export function Navbar() {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <header className="sticky top-0 z-50 border-b border-border/80 bg-background/90 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
        <Link
          href="/"
          className="flex items-center gap-2.5 font-semibold tracking-tight text-foreground"
        >
          <span className="flex size-9 items-center justify-center rounded-lg bg-emerald-600 text-white shadow-sm">
            <Pill className="size-5" />
          </span>
          <span className="text-lg">{SITE_CONFIG.name}</span>
        </Link>

        <nav className="hidden items-center gap-7 md:flex">
          {LANDING_NAV_LINKS.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
            >
              {item.label}
            </a>
          ))}
        </nav>

        <div className="hidden items-center gap-2.5 md:flex">
          <Link
            href="/login"
            className={cn(buttonVariants({ variant: "ghost", size: "default" }))}
          >
            Login
          </Link>
          <Link
            href="/request-access"
            className={cn(
              buttonVariants({ variant: "default", size: "default" }),
              "bg-emerald-600 text-white hover:bg-emerald-700"
            )}
          >
            Request Access
          </Link>
        </div>

        <button
          type="button"
          aria-label={mobileOpen ? "Close menu" : "Open menu"}
          onClick={() => setMobileOpen((prev) => !prev)}
          className="inline-flex size-9 items-center justify-center rounded-lg border border-border text-foreground md:hidden"
        >
          {mobileOpen ? <X className="size-5" /> : <Menu className="size-5" />}
        </button>
      </div>

      {mobileOpen && (
        <div className="border-t border-border bg-background px-4 py-4 md:hidden">
          <nav className="flex flex-col gap-3">
            {LANDING_NAV_LINKS.map((item) => (
              <a
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className="rounded-md px-2 py-1.5 text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                {item.label}
              </a>
            ))}
          </nav>
          <div className="mt-4 flex flex-col gap-2">
            <Link
              href="/login"
              onClick={() => setMobileOpen(false)}
              className={cn(
                buttonVariants({ variant: "outline", size: "lg" }),
                "w-full"
              )}
            >
              Login
            </Link>
            <Link
              href="/request-access"
              onClick={() => setMobileOpen(false)}
              className={cn(
                buttonVariants({ variant: "default", size: "lg" }),
                "w-full bg-emerald-600 text-white hover:bg-emerald-700"
              )}
            >
              Request Access
            </Link>
          </div>
        </div>
      )}
    </header>
  );
}

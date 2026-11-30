import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, Pill, ShieldCheck } from "lucide-react";
import { RequestAccessForm } from "@/components/request-access/request-access-form";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { SITE_CONFIG } from "@/lib/constants";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Request Access",
  description:
    "Submit your Indian pharmacy or medical store details to request onboarding on PharmaDesk.",
};

export default function RequestAccessPage() {
  return (
    <div className="flex min-h-screen flex-col bg-muted/20">
      <header className="border-b border-border bg-background">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-4 sm:px-6">
          <Link
            href="/"
            className="flex items-center gap-2 font-semibold text-foreground"
          >
            <span className="flex size-8 items-center justify-center rounded-lg bg-emerald-600 text-white">
              <Pill className="size-4" />
            </span>
            <span>{SITE_CONFIG.name}</span>
          </Link>

          <div className="flex items-center gap-2">
            <Link
              href="/login"
              className={cn(buttonVariants({ variant: "ghost", size: "sm" }))}
            >
              Store Login
            </Link>
            <Link
              href="/"
              className={cn(
                buttonVariants({ variant: "outline", size: "sm" }),
                "gap-1.5"
              )}
            >
              <ArrowLeft className="size-3.5" />
              Home
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-10 sm:px-6 sm:py-14">
        <Card className="border-border shadow-sm">
          <CardHeader className="space-y-2">
            <div className="flex items-center justify-between">
              <Badge
                variant="secondary"
                className="gap-1 bg-emerald-600/10 text-emerald-700 dark:text-emerald-300"
              >
                <ShieldCheck className="size-3.5" />
                Verified Onboarding
              </Badge>
              <span className="text-xs text-muted-foreground">
                Takes ~2 minutes
              </span>
            </div>
            <CardTitle className="text-2xl sm:text-3xl">
              Request Store Access
            </CardTitle>
            <CardDescription className="text-sm leading-relaxed">
              Submit your pharmacy details below. Our team verifies your Drug
              License and activates your isolated multi-tenant workspace.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <RequestAccessForm />
          </CardContent>
        </Card>
      </main>
    </div>
  );
}

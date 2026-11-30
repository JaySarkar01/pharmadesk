import type { Metadata } from "next";
import Link from "next/link";
import { Ban, LogOut, Pill } from "lucide-react";
import { signOutAction } from "@/app/login/actions";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { SITE_CONFIG } from "@/lib/constants";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Account Suspended",
  description: "Your pharmacy store account is currently suspended.",
};

export default function AccountSuspendedPage() {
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
        </div>
      </header>

      <main className="flex flex-1 items-center justify-center px-4 py-12">
        <Card className="w-full max-w-md border-border shadow-sm">
          <CardHeader className="text-center">
            <div className="mx-auto mb-3 flex size-12 items-center justify-center rounded-full bg-destructive/10 text-destructive">
              <Ban className="size-6" />
            </div>
            <div className="flex justify-center">
              <Badge variant="destructive">Store Suspended</Badge>
            </div>
            <CardTitle className="mt-2 text-2xl">
              Account Access Paused
            </CardTitle>
            <CardDescription className="text-sm leading-relaxed">
              Your pharmacy store workspace is currently suspended. All store
              data access is temporarily disabled.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <p className="rounded-lg border border-border bg-muted/40 p-3.5 text-xs leading-relaxed text-muted-foreground">
              If you believe this is a mistake or need to reactivate your
              subscription, please contact PharmaDesk support.
            </p>
          </CardContent>
          <CardFooter className="flex flex-wrap justify-center gap-2">
            <form action={signOutAction}>
              <Button type="submit" variant="outline" className="gap-1.5">
                <LogOut className="size-4" />
                Sign Out
              </Button>
            </form>
            <Link
              href="/"
              className={cn(buttonVariants({ variant: "ghost" }))}
            >
              Back to Home
            </Link>
          </CardFooter>
        </Card>
      </main>
    </div>
  );
}

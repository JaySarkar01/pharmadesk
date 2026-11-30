import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, Clock, Pill } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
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
  title: "Request Received",
  description:
    "Your PharmaDesk store access request has been received and is pending verification.",
};

export default function RequestAccessThankYouPage() {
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
        <Card className="w-full max-w-lg border-border shadow-sm">
          <CardHeader className="text-center">
            <div className="mx-auto mb-3 flex size-12 items-center justify-center rounded-full bg-emerald-600/10 text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 className="size-7" />
            </div>
            <div className="flex justify-center">
              <Badge variant="secondary" className="gap-1">
                <Clock className="size-3" />
                Pending Approval
              </Badge>
            </div>
            <CardTitle className="mt-2 text-2xl">
              Thank You! Request Received
            </CardTitle>
            <CardDescription className="text-sm leading-relaxed">
              We have received your pharmacy onboarding request. Our team will
              verify your Drug License details and reach out via email or
              mobile once your store workspace is approved.
            </CardDescription>
          </CardHeader>

          <CardContent>
            <div className="rounded-xl border border-border bg-muted/40 p-4 text-sm text-muted-foreground">
              <p className="font-medium text-foreground">What happens next?</p>
              <ol className="mt-2 list-inside list-decimal space-y-1.5 text-xs sm:text-sm">
                <li>Admin reviews your store details &amp; Drug License.</li>
                <li>Your isolated store workspace and owner login are created.</li>
                <li>You receive credentials to sign in at Store Login.</li>
              </ol>
            </div>
          </CardContent>

          <CardFooter className="flex flex-wrap justify-center gap-3">
            <Link
              href="/"
              className={cn(
                buttonVariants({ variant: "outline", size: "default" }),
                "gap-1.5"
              )}
            >
              <ArrowLeft className="size-4" />
              Back to Home
            </Link>
            <Link
              href="/login"
              className={cn(
                buttonVariants({ variant: "default", size: "default" }),
                "bg-emerald-600 text-white hover:bg-emerald-700"
              )}
            >
              Go to Store Login
            </Link>
          </CardFooter>
        </Card>
      </main>
    </div>
  );
}

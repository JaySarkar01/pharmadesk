import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, Pill } from "lucide-react";
import { LoginForm } from "@/components/auth/login-form";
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
  title: "Store Login",
  description: "Sign in to your PharmaDesk pharmacy store workspace.",
};

export default function LoginPage() {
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
      </header>

      <main className="flex flex-1 items-center justify-center px-4 py-12">
        <Card className="w-full max-w-md border-border shadow-sm">
          <CardHeader className="space-y-1.5">
            <Badge variant="secondary" className="w-fit">
              PharmaDesk Portal
            </Badge>
            <CardTitle className="text-2xl">Sign In</CardTitle>
            <CardDescription>
              Sign in with your store or admin credentials to continue.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <LoginForm />
          </CardContent>
          <CardFooter className="flex flex-col gap-2 border-t border-border/60 pt-4 text-center text-xs text-muted-foreground">
            <p>
              Don&apos;t have a store account yet?{" "}
              <Link
                href="/request-access"
                className="font-medium text-emerald-700 hover:underline dark:text-emerald-400"
              >
                Request Access
              </Link>
            </p>
          </CardFooter>
        </Card>
      </main>
    </div>
  );
}

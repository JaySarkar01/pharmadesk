import Link from "next/link";
import { ArrowLeft, Construction, Pill } from "lucide-react";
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

interface PlaceholderPageProps {
  badge: string;
  title: string;
  description: string;
  routePath: string;
  secondaryAction?: {
    label: string;
    href: string;
  };
}

export function PlaceholderPage({
  badge,
  title,
  description,
  routePath,
  secondaryAction,
}: PlaceholderPageProps) {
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
          <span className="font-mono text-xs text-muted-foreground">
            {routePath}
          </span>
        </div>
      </header>

      <main className="flex flex-1 items-center justify-center px-4 py-12">
        <Card className="w-full max-w-md border-border shadow-sm">
          <CardHeader>
            <div className="mb-2 flex items-center justify-between">
              <Badge variant="secondary">{badge}</Badge>
              <Construction className="size-4 text-muted-foreground" />
            </div>
            <CardTitle className="text-2xl">{title}</CardTitle>
            <CardDescription className="text-sm leading-relaxed">
              {description}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="rounded-lg border border-dashed border-border bg-muted/40 p-4 text-xs text-muted-foreground">
              Placeholder route ready at{" "}
              <code className="font-mono font-medium text-foreground">
                {routePath}
              </code>
              . Functionality will be wired in upcoming milestones.
            </div>
          </CardContent>
          <CardFooter className="flex flex-wrap gap-2">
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
            {secondaryAction && (
              <Link
                href={secondaryAction.href}
                className={cn(
                  buttonVariants({ variant: "default", size: "default" }),
                  "bg-emerald-600 text-white hover:bg-emerald-700"
                )}
              >
                {secondaryAction.label}
              </Link>
            )}
          </CardFooter>
        </Card>
      </main>
    </div>
  );
}

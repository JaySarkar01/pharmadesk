import Link from "next/link";
import { ArrowRight, CheckCircle2, ClipboardList, Store } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { HOW_IT_WORKS_STEPS } from "@/lib/constants";
import { cn } from "@/lib/utils";

const STEP_ICONS = {
  "01": ClipboardList,
  "02": CheckCircle2,
  "03": Store,
} as const;

export function HowItWorks() {
  return (
    <section
      id="how-it-works"
      className="border-y border-border/60 bg-muted/30 py-16 sm:py-24"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="mx-auto max-w-2xl text-center">
          <Badge variant="outline" className="mb-3">
            Simple Onboarding
          </Badge>
          <h2 className="text-2xl font-bold tracking-tight text-foreground sm:text-4xl">
            How It Works
          </h2>
          <p className="mt-3 text-base text-muted-foreground">
            Go from request to live counter billing in three verified steps.
          </p>
        </div>

        <div className="mt-12 grid gap-6 md:grid-cols-3">
          {HOW_IT_WORKS_STEPS.map((item) => {
            const Icon = STEP_ICONS[item.step];
            return (
              <div
                key={item.step}
                className="relative rounded-2xl border border-border bg-card p-6 shadow-xs"
              >
                <div className="flex items-center justify-between">
                  <span className="flex size-11 items-center justify-center rounded-xl bg-emerald-600 text-white">
                    <Icon className="size-5" />
                  </span>
                  <span className="font-mono text-sm font-bold text-muted-foreground">
                    STEP {item.step}
                  </span>
                </div>
                <h3 className="mt-5 text-xl font-semibold text-foreground">
                  {item.title}
                </h3>
                <p className="mt-1 text-sm font-medium text-emerald-700 dark:text-emerald-400">
                  {item.subtitle}
                </p>
                <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
                  {item.description}
                </p>
              </div>
            );
          })}
        </div>

        <div className="mt-10 flex justify-center">
          <Link
            href="/request-access"
            className={cn(
              buttonVariants({ variant: "default", size: "lg" }),
              "h-11 gap-2 bg-emerald-600 px-6 text-white hover:bg-emerald-700"
            )}
          >
            Submit Store Request
            <ArrowRight className="size-4" />
          </Link>
        </div>
      </div>
    </section>
  );
}

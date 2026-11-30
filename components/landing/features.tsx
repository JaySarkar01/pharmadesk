import {
  BellRing,
  CalendarClock,
  FileSpreadsheet,
  Pill,
  ReceiptIndianRupee,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { FEATURES } from "@/lib/constants";

const FEATURE_ICONS = {
  billing: ReceiptIndianRupee,
  "batch-expiry": CalendarClock,
  "gst-reports": FileSpreadsheet,
  generics: Pill,
  "stock-alerts": BellRing,
} as const;

export function Features() {
  return (
    <section id="features" className="py-16 sm:py-24">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="mx-auto max-w-2xl text-center">
          <Badge variant="outline" className="mb-3">
            Core Capabilities
          </Badge>
          <h2 className="text-2xl font-bold tracking-tight text-foreground sm:text-4xl">
            Everything a Modern Chemist Counter Needs
          </h2>
          <p className="mt-3 text-base text-muted-foreground">
            Designed around Indian pharmacy workflows—from strip-to-tablet
            conversions to GST compliance and expiry prevention.
          </p>
        </div>

        <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((feature) => {
            const Icon = FEATURE_ICONS[feature.id];
            return (
              <Card
                key={feature.id}
                className="border-border/80 transition-shadow hover:shadow-md"
              >
                <CardHeader>
                  <div className="mb-2 flex items-center justify-between">
                    <span className="flex size-10 items-center justify-center rounded-lg bg-emerald-600/10 text-emerald-700 dark:text-emerald-400">
                      <Icon className="size-5" />
                    </span>
                    <Badge variant="secondary" className="text-xs font-medium">
                      {feature.highlight}
                    </Badge>
                  </div>
                  <CardTitle className="text-lg">{feature.title}</CardTitle>
                </CardHeader>
                <CardContent>
                  <CardDescription className="text-sm leading-relaxed">
                    {feature.description}
                  </CardDescription>
                </CardContent>
              </Card>
            );
          })}
        </div>
      </div>
    </section>
  );
}

import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { DoctorForm } from "@/components/dashboard/doctors/doctor-form";
import { buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { getCurrentProfile } from "@/lib/supabase/profile";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Add Doctor" };

async function NewDoctorGuard() {
  const profile = await getCurrentProfile();
  if (!profile) redirect("/login");
  return <DoctorForm />;
}

export default function NewDoctorPage() {
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <Link
          href="/dashboard/doctors"
          className={cn(
            buttonVariants({ variant: "ghost", size: "sm" }),
            "mb-2 gap-1.5 pl-0 text-muted-foreground"
          )}
        >
          <ArrowLeft className="size-3.5" />
          Back to Doctors
        </Link>
        <h1 className="text-2xl font-bold tracking-tight">Add Doctor</h1>
      </div>

      <Card className="shadow-sm">
        <CardHeader>
          <CardTitle className="text-base">Doctor Details</CardTitle>
          <CardDescription>
            Store prescribing doctor info and registration number for compliance.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Suspense
            fallback={
              <div className="h-56 animate-pulse rounded-lg bg-muted/40" />
            }
          >
            <NewDoctorGuard />
          </Suspense>
        </CardContent>
      </Card>
    </div>
  );
}

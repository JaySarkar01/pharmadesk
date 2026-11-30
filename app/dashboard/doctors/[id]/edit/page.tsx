import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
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
import { getDoctorById } from "@/lib/dashboard/doctor-queries";
import { getCurrentProfile } from "@/lib/supabase/profile";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Edit Doctor" };

async function EditDoctorContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const [{ id }, profile] = await Promise.all([params, getCurrentProfile()]);
  if (!profile) redirect("/login");

  const doctor = await getDoctorById(id);
  if (!doctor) notFound();

  return <DoctorForm doctor={doctor} />;
}

export default function EditDoctorPage(props: {
  params: Promise<{ id: string }>;
}) {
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
        <h1 className="text-2xl font-bold tracking-tight">Edit Doctor</h1>
      </div>

      <Card className="shadow-sm">
        <CardHeader>
          <CardTitle className="text-base">Update Doctor Details</CardTitle>
          <CardDescription>
            Update registration number, specialization, or clinic details.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Suspense
            fallback={
              <div className="h-56 animate-pulse rounded-lg bg-muted/40" />
            }
          >
            <EditDoctorContent params={props.params} />
          </Suspense>
        </CardContent>
      </Card>
    </div>
  );
}

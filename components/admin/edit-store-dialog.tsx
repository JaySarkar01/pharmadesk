"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { updateStoreInfoAction } from "@/app/admin/actions";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { StoreRow } from "@/lib/admin/queries";
import { STORE_PLANS } from "@/lib/validations/admin-store";
import { INDIAN_STATES } from "@/lib/validations/shop-request";

const SELECT_CLS =
  "flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring";

export function EditStoreDialog({
  store,
  open,
  onOpenChange,
}: {
  store: StoreRow;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const [name, setName] = useState(store.name);
  const [plan, setPlan] = useState(store.plan);
  const [ownerName, setOwnerName] = useState(store.owner_name);
  const [mobile, setMobile] = useState(store.mobile);
  const [email, setEmail] = useState(store.email || store.owner_email || "");
  const [address, setAddress] = useState(store.address);
  const [city, setCity] = useState(store.city);
  const [state, setState] = useState(store.state);
  const [gstin, setGstin] = useState(store.gstin);
  const [drugLicenseNo, setDrugLicenseNo] = useState(store.drug_license_no);

  const planOptions = STORE_PLANS.includes(
    plan as (typeof STORE_PLANS)[number]
  )
    ? STORE_PLANS
    : ([...STORE_PLANS, plan] as const);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    startTransition(async () => {
      const res = await updateStoreInfoAction({
        storeId: store.id,
        name,
        plan,
        owner_name: ownerName,
        mobile,
        email,
        address,
        city,
        state,
        gstin,
        drug_license_no: drugLicenseNo,
      });

      if (!res.ok) {
        setError(res.error ?? "Failed to update store information.");
        return;
      }

      onOpenChange(false);
      router.refresh();
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Edit Store Information</DialogTitle>
          <DialogDescription>
            Update pharmacy profile, contact details, GSTIN, and Drug License No.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <div
              role="alert"
              className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
            >
              {error}
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1 sm:col-span-2">
              <Label htmlFor={`store-name-${store.id}`}>Store Name *</Label>
              <Input
                id={`store-name-${store.id}`}
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </div>

            <div className="space-y-1">
              <Label htmlFor={`store-owner-${store.id}`}>Owner Name</Label>
              <Input
                id={`store-owner-${store.id}`}
                value={ownerName}
                onChange={(e) => setOwnerName(e.target.value)}
                placeholder="Full name"
              />
            </div>

            <div className="space-y-1">
              <Label htmlFor={`store-plan-${store.id}`}>Subscription Plan</Label>
              <select
                id={`store-plan-${store.id}`}
                value={plan}
                onChange={(e) => setPlan(e.target.value)}
                className={SELECT_CLS}
              >
                {planOptions.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <Label htmlFor={`store-mobile-${store.id}`}>Mobile / Phone</Label>
              <Input
                id={`store-mobile-${store.id}`}
                value={mobile}
                onChange={(e) => setMobile(e.target.value)}
                placeholder="10-digit mobile"
              />
            </div>

            <div className="space-y-1">
              <Label htmlFor={`store-email-${store.id}`}>Store Email</Label>
              <Input
                id={`store-email-${store.id}`}
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="store@example.com"
              />
            </div>

            <div className="space-y-1">
              <Label htmlFor={`store-gstin-${store.id}`}>GSTIN</Label>
              <Input
                id={`store-gstin-${store.id}`}
                value={gstin}
                onChange={(e) => setGstin(e.target.value.toUpperCase())}
                placeholder="15-char GSTIN"
                maxLength={15}
              />
            </div>

            <div className="space-y-1">
              <Label htmlFor={`store-dl-${store.id}`}>Drug License No.</Label>
              <Input
                id={`store-dl-${store.id}`}
                value={drugLicenseNo}
                onChange={(e) => setDrugLicenseNo(e.target.value)}
                placeholder="DL-20B / 21B..."
              />
            </div>

            <div className="space-y-1 sm:col-span-2">
              <Label htmlFor={`store-address-${store.id}`}>Street Address</Label>
              <Input
                id={`store-address-${store.id}`}
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Shop no., building, street"
              />
            </div>

            <div className="space-y-1">
              <Label htmlFor={`store-city-${store.id}`}>City</Label>
              <Input
                id={`store-city-${store.id}`}
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="City"
              />
            </div>

            <div className="space-y-1">
              <Label htmlFor={`store-state-${store.id}`}>State</Label>
              <Input
                id={`store-state-${store.id}`}
                list={`indian-states-${store.id}`}
                value={state}
                onChange={(e) => setState(e.target.value)}
                placeholder="State"
              />
              <datalist id={`indian-states-${store.id}`}>
                {INDIAN_STATES.map((st) => (
                  <option key={st} value={st} />
                ))}
              </datalist>
            </div>
          </div>

          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={pending}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={pending}>
              {pending && <Loader2 className="mr-1.5 size-4 animate-spin" />}
              Save Changes
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

import type { Metadata } from "next";
import { PartyNewPageView } from "@/components/dashboard/parties/party-pages";

export const metadata: Metadata = { title: "Add Supplier" };

export default function NewSupplierPage() {
  return <PartyNewPageView partyType="supplier" />;
}

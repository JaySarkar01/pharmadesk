import type { Metadata } from "next";
import { PartyNewPageView } from "@/components/dashboard/parties/party-pages";

export const metadata: Metadata = { title: "Add Customer" };

export default function NewCustomerPage() {
  return <PartyNewPageView partyType="customer" />;
}

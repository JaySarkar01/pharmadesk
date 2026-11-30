import type { Metadata } from "next";
import { PartyLedgerPageView } from "@/components/dashboard/parties/party-pages";

export const metadata: Metadata = { title: "Supplier Ledger" };

export default function SupplierLedgerPage(props: {
  params: Promise<{ id: string }>;
}) {
  return <PartyLedgerPageView partyType="supplier" params={props.params} />;
}

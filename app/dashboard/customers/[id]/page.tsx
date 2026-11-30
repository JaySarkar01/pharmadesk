import type { Metadata } from "next";
import { PartyLedgerPageView } from "@/components/dashboard/parties/party-pages";

export const metadata: Metadata = { title: "Customer Ledger" };

export default function CustomerLedgerPage(props: {
  params: Promise<{ id: string }>;
}) {
  return <PartyLedgerPageView partyType="customer" params={props.params} />;
}

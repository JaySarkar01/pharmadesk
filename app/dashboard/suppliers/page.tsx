import type { Metadata } from "next";
import { PartyListPageView } from "@/components/dashboard/parties/party-pages";

export const metadata: Metadata = {
  title: "Suppliers",
  description: "Supplier master and credit/debit ledgers.",
};

export default function SuppliersPage(props: {
  searchParams: Promise<{ search?: string }>;
}) {
  return (
    <PartyListPageView partyType="supplier" searchParams={props.searchParams} />
  );
}

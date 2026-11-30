import type { Metadata } from "next";
import { PartyListPageView } from "@/components/dashboard/parties/party-pages";

export const metadata: Metadata = {
  title: "Customers",
  description: "Customer master and credit/debit ledgers.",
};

export default function CustomersPage(props: {
  searchParams: Promise<{ search?: string }>;
}) {
  return (
    <PartyListPageView partyType="customer" searchParams={props.searchParams} />
  );
}

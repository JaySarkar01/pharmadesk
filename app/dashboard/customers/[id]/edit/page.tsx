import type { Metadata } from "next";
import { PartyEditPageView } from "@/components/dashboard/parties/party-pages";

export const metadata: Metadata = { title: "Edit Customer" };

export default function EditCustomerPage(props: {
  params: Promise<{ id: string }>;
}) {
  return <PartyEditPageView partyType="customer" params={props.params} />;
}

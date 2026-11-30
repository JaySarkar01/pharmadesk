import type { Metadata } from "next";
import { PartyEditPageView } from "@/components/dashboard/parties/party-pages";

export const metadata: Metadata = { title: "Edit Supplier" };

export default function EditSupplierPage(props: {
  params: Promise<{ id: string }>;
}) {
  return <PartyEditPageView partyType="supplier" params={props.params} />;
}

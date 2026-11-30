"use client";

import { useEffect } from "react";
import Link from "next/link";
import { ArrowLeft, FileText, Printer } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import type { BillDetail } from "@/lib/dashboard/billing-queries";
import { formatInr } from "@/lib/dashboard/ledger-utils";
import { cn } from "@/lib/utils";

const ONES = [
  "",
  "One",
  "Two",
  "Three",
  "Four",
  "Five",
  "Six",
  "Seven",
  "Eight",
  "Nine",
  "Ten",
  "Eleven",
  "Twelve",
  "Thirteen",
  "Fourteen",
  "Fifteen",
  "Sixteen",
  "Seventeen",
  "Eighteen",
  "Nineteen",
];
const TENS = [
  "",
  "",
  "Twenty",
  "Thirty",
  "Forty",
  "Fifty",
  "Sixty",
  "Seventy",
  "Eighty",
  "Ninety",
];

function twoDigits(n: number): string {
  if (n < 20) return ONES[n];
  return `${TENS[Math.floor(n / 10)]}${n % 10 ? ` ${ONES[n % 10]}` : ""}`;
}

function threeDigits(n: number): string {
  const h = Math.floor(n / 100);
  const rem = n % 100;
  if (!h) return twoDigits(rem);
  return `${ONES[h]} Hundred${rem ? ` ${twoDigits(rem)}` : ""}`;
}

function rupeesInWords(amount: number): string {
  const rounded = Math.round((Number(amount) || 0) * 100);
  const rupees = Math.floor(rounded / 100);
  const paise = rounded % 100;

  if (rupees === 0 && paise === 0) return "Rupees Zero Only";

  const parts: string[] = [];
  const crore = Math.floor(rupees / 10000000);
  const lakh = Math.floor((rupees % 10000000) / 100000);
  const thousand = Math.floor((rupees % 100000) / 1000);
  const rest = rupees % 1000;

  if (crore) parts.push(`${threeDigits(crore)} Crore`);
  if (lakh) parts.push(`${twoDigits(lakh)} Lakh`);
  if (thousand) parts.push(`${twoDigits(thousand)} Thousand`);
  if (rest) parts.push(threeDigits(rest));

  const rupeeText = `Rupees ${parts.join(" ") || "Zero"}`;
  const paiseText = paise > 0 ? ` and ${twoDigits(paise)} Paise` : "";
  return `${rupeeText}${paiseText} Only`;
}

export function BillPrintViews({
  detail,
  format,
  autoPrint,
}: {
  detail: BillDetail;
  format: "80mm" | "a4";
  autoPrint: boolean;
}) {
  const { sale, items, storeHeader } = detail;
  const cgst = Math.round((sale.gst_amount / 2) * 100) / 100;
  const sgst = Math.round((sale.gst_amount - cgst) * 100) / 100;
  const balanceDue = Math.max(
    0,
    Math.round((sale.total_amount - sale.paid_amount) * 100) / 100
  );

  useEffect(() => {
    if (!autoPrint) return;
    const timer = setTimeout(() => {
      window.print();
    }, 250);
    return () => clearTimeout(timer);
  }, [autoPrint]);

  const billDateFormatted = new Date(sale.bill_date).toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });

  return (
    <div className="space-y-4">
      {/* Dynamic @page CSS matching selected format */}
      <style>{`
        @media print {
          @page {
            size: ${format === "80mm" ? "80mm auto" : "A4 portrait"};
            margin: ${format === "80mm" ? "3mm" : "10mm"};
          }
          body {
            background: #ffffff !important;
          }
        }
      `}</style>

      {/* Non-printing Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-background p-3 print:hidden">
        <div className="flex items-center gap-2">
          <Link
            href={`/dashboard/bills/${sale.id}`}
            className={cn(
              buttonVariants({ variant: "ghost", size: "sm" }),
              "gap-1.5"
            )}
          >
            <ArrowLeft className="size-3.5" />
            Back to Bill
          </Link>
          <span className="font-mono text-sm font-semibold">{sale.bill_no}</span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href={`/dashboard/bills/${sale.id}/print?format=80mm`}
            className={cn(
              buttonVariants({
                variant: format === "80mm" ? "default" : "outline",
                size: "sm",
              }),
              "gap-1.5",
              format === "80mm" && "bg-emerald-600 text-white hover:bg-emerald-700"
            )}
          >
            <Printer className="size-3.5" />
            80mm Thermal
          </Link>
          <Link
            href={`/dashboard/bills/${sale.id}/print?format=a4`}
            className={cn(
              buttonVariants({
                variant: format === "a4" ? "default" : "outline",
                size: "sm",
              }),
              "gap-1.5",
              format === "a4" && "bg-emerald-600 text-white hover:bg-emerald-700"
            )}
          >
            <FileText className="size-3.5" />
            A4 Invoice
          </Link>
          <Button
            type="button"
            size="sm"
            onClick={() => window.print()}
            className="gap-1.5 bg-emerald-600 text-white hover:bg-emerald-700"
          >
            <Printer className="size-3.5" />
            Print Now
          </Button>
        </div>
      </div>

      {format === "80mm" ? (
        /* ── 80mm Thermal Receipt ── */
        <div className="mx-auto w-[76mm] rounded border bg-white p-3 font-mono text-[11px] leading-snug text-black shadow-sm print:w-full print:border-0 print:p-0 print:shadow-none">
          <div className="border-b border-dashed border-black pb-2 text-center">
            <p className="text-sm font-bold uppercase">{storeHeader.name}</p>
            {storeHeader.address && <p>{storeHeader.address}</p>}
            {storeHeader.mobile && <p>Ph: {storeHeader.mobile}</p>}
            {storeHeader.gstin && <p>GSTIN: {storeHeader.gstin}</p>}
            {storeHeader.drug_license_no && (
              <p>D.L. No: {storeHeader.drug_license_no}</p>
            )}
          </div>

          {sale.status !== "completed" && (
            <div className="my-1.5 border border-black py-0.5 text-center font-bold uppercase">
              *** {sale.status} ***
            </div>
          )}

          <div className="space-y-0.5 border-b border-dashed border-black py-1.5">
            <div className="flex justify-between">
              <span>
                Bill: <strong>{sale.bill_no}</strong>
              </span>
              <span>Mode: {sale.payment_mode}</span>
            </div>
            <div>Date: {billDateFormatted}</div>
            <div>
              Patient: {sale.customer_name ?? "Walk-in"}
              {sale.customer_mobile ? ` (${sale.customer_mobile})` : ""}
            </div>
            {sale.doctor_name && <div>Dr: {sale.doctor_name}</div>}
          </div>

          <table className="w-full border-b border-dashed border-black py-1 text-[10px]">
            <thead>
              <tr className="border-b border-dashed border-black text-left">
                <th className="py-1">Item / Batch</th>
                <th className="py-1 text-right">Qty</th>
                <th className="py-1 text-right">Amt</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr key={item.id} className="align-top">
                  <td className="py-1 pr-1">
                    <div className="font-semibold">{item.product_name}</div>
                    <div className="text-[9px]">
                      {item.batch_no} · Exp{" "}
                      {new Date(item.expiry_date).toLocaleDateString("en-IN", {
                        month: "2-digit",
                        year: "2-digit",
                      })}{" "}
                      · MRP {Number(item.mrp).toFixed(2)}
                    </div>
                  </td>
                  <td className="py-1 text-right whitespace-nowrap">
                    {item.qty_base_units}u
                  </td>
                  <td className="py-1 text-right whitespace-nowrap">
                    {Number(item.line_total).toFixed(2)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="space-y-0.5 border-b border-dashed border-black py-1.5">
            <div className="flex justify-between">
              <span>Value of Goods</span>
              <span>{sale.subtotal.toFixed(2)}</span>
            </div>
            {sale.discount_amount > 0 && (
              <div className="flex justify-between">
                <span>Discount ({sale.discount_percent}%)</span>
                <span>-{sale.discount_amount.toFixed(2)}</span>
              </div>
            )}
            <div className="flex justify-between text-[10px]">
              <span>Taxable: {sale.taxable_amount.toFixed(2)}</span>
              <span>
                CGST {cgst.toFixed(2)} + SGST {sgst.toFixed(2)}
              </span>
            </div>
            <div className="flex justify-between border-t border-dashed border-black pt-1 text-xs font-bold">
              <span>BILL TOTAL</span>
              <span>Rs. {sale.total_amount.toFixed(2)}</span>
            </div>
            <div className="flex justify-between">
              <span>Paid ({sale.payment_mode})</span>
              <span>{sale.paid_amount.toFixed(2)}</span>
            </div>
            {balanceDue > 0 && (
              <div className="flex justify-between font-semibold">
                <span>Balance Due</span>
                <span>{balanceDue.toFixed(2)}</span>
              </div>
            )}
          </div>

          <div className="pt-2 text-center text-[10px]">
            <p>GST included in MRP as applicable.</p>
            <p className="font-semibold">Get Well Soon • Thank You!</p>
          </div>
        </div>
      ) : (
        /* ── A4 Tax Invoice ── */
        <div className="mx-auto max-w-[210mm] rounded-lg border bg-white p-8 text-xs text-black shadow-sm print:max-w-none print:rounded-none print:border-0 print:p-0 print:shadow-none">
          {/* Header */}
          <div className="flex items-start justify-between border-b-2 border-black pb-4">
            <div className="space-y-0.5">
              <h2 className="text-xl font-bold uppercase tracking-tight">
                {storeHeader.name}
              </h2>
              {storeHeader.address && <p>{storeHeader.address}</p>}
              {storeHeader.mobile && <p>Mobile: {storeHeader.mobile}</p>}
              <div className="flex flex-wrap gap-4 pt-1 text-[11px] font-medium">
                {storeHeader.gstin && <span>GSTIN: {storeHeader.gstin}</span>}
                {storeHeader.drug_license_no && (
                  <span>D.L. No: {storeHeader.drug_license_no}</span>
                )}
              </div>
            </div>

            <div className="text-right">
              <p className="text-base font-bold uppercase">
                {sale.status === "cancelled" ? "CANCELLED INVOICE" : "TAX INVOICE"}
              </p>
              <p className="mt-1 font-mono text-sm font-bold">
                Bill No: {sale.bill_no}
              </p>
              <p className="text-[11px]">Date: {billDateFormatted}</p>
              <p className="text-[11px]">Payment: {sale.payment_mode}</p>
            </div>
          </div>

          {/* Patient & Doctor */}
          <div className="grid grid-cols-2 gap-4 border-b border-black/30 py-3">
            <div>
              <p className="text-[10px] font-bold uppercase text-black/60">
                Patient / Customer
              </p>
              <p className="font-semibold">
                {sale.customer_name ?? "Walk-in Customer"}
              </p>
              {sale.customer_mobile && <p>Ph: {sale.customer_mobile}</p>}
              {sale.customer_address && <p>{sale.customer_address}</p>}
              {sale.customer_gstin && (
                <p className="font-mono">GSTIN: {sale.customer_gstin}</p>
              )}
            </div>
            <div className="text-right">
              <p className="text-[10px] font-bold uppercase text-black/60">
                Prescribed By
              </p>
              <p className="font-semibold">
                {sale.doctor_name ?? "Self / Counter"}
              </p>
              {sale.doctor_registration_no && (
                <p className="font-mono">
                  Reg No: {sale.doctor_registration_no}
                </p>
              )}
            </div>
          </div>

          {/* Items */}
          <table className="mt-3 w-full border-collapse border border-black/40 text-[11px]">
            <thead>
              <tr className="bg-black/5 text-left">
                <th className="border border-black/30 px-2 py-1.5">#</th>
                <th className="border border-black/30 px-2 py-1.5">Medicine</th>
                <th className="border border-black/30 px-2 py-1.5">HSN</th>
                <th className="border border-black/30 px-2 py-1.5">Batch</th>
                <th className="border border-black/30 px-2 py-1.5">Exp</th>
                <th className="border border-black/30 px-2 py-1.5 text-right">
                  Qty
                </th>
                <th className="border border-black/30 px-2 py-1.5 text-right">
                  MRP
                </th>
                <th className="border border-black/30 px-2 py-1.5 text-right">
                  Disc
                </th>
                <th className="border border-black/30 px-2 py-1.5 text-right">
                  Taxable
                </th>
                <th className="border border-black/30 px-2 py-1.5 text-right">
                  GST
                </th>
                <th className="border border-black/30 px-2 py-1.5 text-right">
                  Amount
                </th>
              </tr>
            </thead>
            <tbody>
              {items.map((item, idx) => (
                <tr key={item.id}>
                  <td className="border border-black/20 px-2 py-1">{idx + 1}</td>
                  <td className="border border-black/20 px-2 py-1">
                    <div className="font-semibold">{item.product_name}</div>
                    {item.product_company && (
                      <div className="text-[10px] text-black/60">
                        {item.product_company}
                      </div>
                    )}
                  </td>
                  <td className="border border-black/20 px-2 py-1 font-mono">
                    {item.product_hsn || "—"}
                  </td>
                  <td className="border border-black/20 px-2 py-1 font-mono">
                    {item.batch_no}
                  </td>
                  <td className="border border-black/20 px-2 py-1 whitespace-nowrap">
                    {new Date(item.expiry_date).toLocaleDateString("en-IN", {
                      month: "short",
                      year: "2-digit",
                    })}
                  </td>
                  <td className="border border-black/20 px-2 py-1 text-right tabular-nums">
                    {item.qty_base_units} {item.product_unit}
                  </td>
                  <td className="border border-black/20 px-2 py-1 text-right tabular-nums">
                    {item.mrp.toFixed(2)}
                  </td>
                  <td className="border border-black/20 px-2 py-1 text-right tabular-nums">
                    {item.discount_amount.toFixed(2)}
                  </td>
                  <td className="border border-black/20 px-2 py-1 text-right tabular-nums">
                    {item.taxable_amount.toFixed(2)}
                  </td>
                  <td className="border border-black/20 px-2 py-1 text-right tabular-nums">
                    {item.gst_amount.toFixed(2)} ({item.gst_percent}%)
                  </td>
                  <td className="border border-black/20 px-2 py-1 text-right font-semibold tabular-nums">
                    {item.line_total.toFixed(2)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {/* Totals & Footer */}
          <div className="mt-4 grid grid-cols-2 gap-6">
            <div className="space-y-2">
              <div>
                <p className="text-[10px] font-bold uppercase text-black/60">
                  Amount in Words
                </p>
                <p className="font-medium">{rupeesInWords(sale.total_amount)}</p>
              </div>
              {sale.notes && (
                <div>
                  <p className="text-[10px] font-bold uppercase text-black/60">
                    Notes
                  </p>
                  <p>{sale.notes}</p>
                </div>
              )}
              <p className="pt-4 text-[10px] text-black/70">
                Terms: Medicines once sold can be returned/amended against
                original invoice only. Subject to local jurisdiction.
              </p>
            </div>

            <div className="space-y-1.5 rounded border border-black/30 p-3">
              <div className="flex justify-between">
                <span>Value of Goods</span>
                <span className="tabular-nums">{formatInr(sale.subtotal)}</span>
              </div>
              <div className="flex justify-between">
                <span>Discount ({sale.discount_percent}%)</span>
                <span className="tabular-nums">
                  -{formatInr(sale.discount_amount)}
                </span>
              </div>
              <div className="flex justify-between">
                <span>Taxable Amount</span>
                <span className="tabular-nums">
                  {formatInr(sale.taxable_amount)}
                </span>
              </div>
              <div className="flex justify-between">
                <span>CGST</span>
                <span className="tabular-nums">{formatInr(cgst)}</span>
              </div>
              <div className="flex justify-between">
                <span>SGST</span>
                <span className="tabular-nums">{formatInr(sgst)}</span>
              </div>
              <div className="flex justify-between border-t border-black pt-1.5 text-sm font-bold">
                <span>Bill Total</span>
                <span className="tabular-nums">
                  {formatInr(sale.total_amount)}
                </span>
              </div>
              <div className="flex justify-between text-[11px]">
                <span>Paid ({sale.payment_mode})</span>
                <span className="tabular-nums">
                  {formatInr(sale.paid_amount)}
                </span>
              </div>
              {balanceDue > 0 && (
                <div className="flex justify-between text-[11px] font-semibold">
                  <span>Balance Due</span>
                  <span className="tabular-nums">{formatInr(balanceDue)}</span>
                </div>
              )}
            </div>
          </div>

          <div className="mt-10 flex justify-end">
            <div className="w-48 border-t border-black pt-1 text-center text-[11px]">
              Authorized Signatory ({storeHeader.name})
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

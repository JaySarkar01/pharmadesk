"use client";

import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { todayIstIso } from "@/lib/utils";
import type { Product } from "@/types";

function escapeCsvCell(value: string | number | boolean): string {
  const str = String(value ?? "");
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function CsvDownloadButton({ products }: { products: Product[] }) {
  function handleDownload() {
    const headers = [
      "name",
      "company",
      "composition",
      "hsn_code",
      "gst_percent",
      "pack_size",
      "unit",
      "rack",
      "schedule",
      "reorder_level",
      "is_active",
    ];

    const lines = [
      headers.join(","),
      ...products.map((p) =>
        [
          escapeCsvCell(p.name),
          escapeCsvCell(p.company),
          escapeCsvCell(p.composition),
          escapeCsvCell(p.hsn_code),
          escapeCsvCell(Number(p.gst_percent)),
          escapeCsvCell(p.pack_size),
          escapeCsvCell(p.unit),
          escapeCsvCell(p.rack),
          escapeCsvCell(p.schedule),
          escapeCsvCell(p.reorder_level),
          escapeCsvCell(p.is_active),
        ].join(",")
      ),
    ];

    const blob = new Blob([lines.join("\r\n")], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `pharmadesk-products-${todayIstIso()}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  return (
    <Button
      type="button"
      onClick={handleDownload}
      disabled={products.length === 0}
      className="gap-1.5 bg-emerald-600 text-white hover:bg-emerald-700"
    >
      <Download className="size-4" />
      Download CSV ({products.length} products)
    </Button>
  );
}

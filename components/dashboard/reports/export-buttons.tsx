"use client";

import { FileDown, FileSpreadsheet } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  type ExportOptions,
  exportToExcel,
  exportToPdf,
} from "@/lib/export/export-utils";

export function ExportButtons({
  getOptions,
  disabled = false,
}: {
  getOptions: () => ExportOptions;
  disabled?: boolean;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={disabled}
        onClick={() => exportToExcel(getOptions())}
      >
        <FileSpreadsheet className="mr-1.5 size-4 text-emerald-600" />
        Export Excel
      </Button>
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={disabled}
        onClick={() => exportToPdf(getOptions())}
      >
        <FileDown className="mr-1.5 size-4 text-rose-600" />
        Export PDF
      </Button>
    </div>
  );
}

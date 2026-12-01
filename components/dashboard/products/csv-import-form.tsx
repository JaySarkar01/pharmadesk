"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  Download,
  Loader2,
  Upload,
} from "lucide-react";
import { importProductsAction } from "@/app/dashboard/products/actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  PRODUCT_SCHEDULES,
  PRODUCT_UNITS,
  type ProductInput,
  productSchema,
} from "@/lib/validations/product";
import type { ProductSchedule, ProductUnit } from "@/types";

interface ParsedPreviewRow {
  rowNumber: number;
  valid: boolean;
  error?: string;
  data: ProductInput;
}

/** RFC-4180 aware CSV line parser handling quoted fields and embedded commas. */
function parseCsvLines(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(field.trim());
      field = "";
    } else if (ch === "\r" && next === "\n") {
      row.push(field.trim());
      rows.push(row);
      row = [];
      field = "";
      i++;
    } else if (ch === "\n" || ch === "\r") {
      row.push(field.trim());
      rows.push(row);
      row = [];
      field = "";
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field.trim());
    rows.push(row);
  }

  return rows.filter((r) => r.some((cell) => cell !== ""));
}

const SAMPLE_CSV = [
  "name,company,composition,hsn_code,gst_percent,pack_size,unit,rack,schedule,reorder_level",
  '"Dolo 650 Tablet","Micro Labs Ltd","Paracetamol IP 650mg",30049099,12,15,TAB,A-01,OTC,30',
  '"Azithral 500 Tablet","Alembic Pharmaceuticals","Azithromycin IP 500mg",30042099,12,5,TAB,B-04,H,20',
  '"Pan-D Capsule PR","Alkem Laboratories","Pantoprazole 40mg + Domperidone 30mg",30049099,12,15,CAP,A-03,H,30',
].join("\r\n");

export function CsvImportForm() {
  const router = useRouter();
  const [preview, setPreview] = useState<ParsedPreviewRow[]>([]);
  const [importing, setImporting] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  function handleDownloadTemplate() {
    const blob = new Blob([SAMPLE_CSV], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "pharmadesk-products-template.csv";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    setError(null);
    setStatusMessage(null);
    const file = e.target.files?.[0];
    if (!file) return;

    const text = (await file.text()).replace(/^\uFEFF/, "");
    const matrix = parseCsvLines(text);
    if (matrix.length < 2) {
      setError("CSV file must include a header row and at least one product row.");
      setPreview([]);
      return;
    }

    const headers = matrix[0].map((h) => h.toLowerCase().trim());
    const idx = (col: string) => headers.indexOf(col);

    if (idx("name") === -1) {
      setError('Missing required column "name" in CSV header.');
      setPreview([]);
      return;
    }

    const parsedRows: ParsedPreviewRow[] = matrix.slice(1).map((cols, i) => {
      const get = (col: string) => {
        const c = idx(col);
        return c >= 0 ? (cols[c] ?? "") : "";
      };

      const rawUnit = get("unit").toUpperCase();
      const unit: ProductUnit = (PRODUCT_UNITS as readonly string[]).includes(
        rawUnit
      )
        ? (rawUnit as ProductUnit)
        : "TAB";

      const rawSchedule = get("schedule").toUpperCase();
      const schedule: ProductSchedule = (
        PRODUCT_SCHEDULES as readonly string[]
      ).includes(rawSchedule)
        ? (rawSchedule as ProductSchedule)
        : "OTC";

      const gstNum = get("gst_percent") === "" ? 12 : Number(get("gst_percent"));
      const packNum = get("pack_size") === "" ? 10 : Number(get("pack_size"));
      const reorderNum =
        get("reorder_level") === "" ? 0 : Number(get("reorder_level"));
      const isActiveRaw = get("is_active").toLowerCase();

      const candidate: ProductInput = {
        name: get("name"),
        company: get("company"),
        composition: get("composition"),
        hsn_code: get("hsn_code"),
        gst_percent: gstNum,
        pack_size: packNum,
        unit,
        rack: get("rack"),
        schedule,
        reorder_level: reorderNum,
        is_active: isActiveRaw === "false" ? false : true,
      };

      const validation = productSchema.safeParse(candidate);
      return {
        rowNumber: i + 2,
        valid: validation.success,
        error: validation.success
          ? undefined
          : validation.error.issues[0]?.message,
        data: validation.success ? validation.data : candidate,
      };
    });

    setPreview(parsedRows);
  }

  const validRows = preview.filter((r) => r.valid).map((r) => r.data);
  const invalidCount = preview.length - validRows.length;

  async function handleImport() {
    if (validRows.length === 0) return;
    setImporting(true);
    setError(null);
    setStatusMessage(null);

    const res = await importProductsAction(validRows);
    setImporting(false);

    if (!res.ok) {
      setError(res.error ?? "Import failed.");
      return;
    }

    setStatusMessage(res.message ?? "Products imported.");
    router.refresh();
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-dashed bg-muted/30 p-4">
        <div className="space-y-1">
          <p className="text-sm font-medium">1. Prepare your CSV file</p>
          <p className="text-xs text-muted-foreground">
            Required column: <code>name</code>. Optional: <code>company</code>,{" "}
            <code>composition</code>, <code>hsn_code</code>,{" "}
            <code>gst_percent</code>, <code>pack_size</code>, <code>unit</code>,{" "}
            <code>rack</code>, <code>schedule</code>, <code>reorder_level</code>.
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="gap-1.5"
          onClick={handleDownloadTemplate}
        >
          <Download className="size-3.5" />
          Download Template
        </Button>
      </div>

      <div className="space-y-2">
        <label
          htmlFor="csv-upload"
          className="block text-sm font-medium text-foreground"
        >
          2. Upload CSV file
        </label>
        <input
          id="csv-upload"
          type="file"
          accept=".csv,text/csv"
          onChange={handleFileChange}
          className="block w-full max-w-md cursor-pointer rounded-lg border border-input bg-background px-3 py-2 text-sm file:mr-3 file:rounded-md file:border-0 file:bg-emerald-50 file:px-3 file:py-1 file:text-xs file:font-medium file:text-emerald-700"
        />
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive"
        >
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {statusMessage && (
        <div className="flex items-center justify-between gap-3 rounded-lg border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="size-4 shrink-0 text-emerald-600" />
            {statusMessage}
          </span>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => router.push("/dashboard/products")}
          >
            View Products
          </Button>
        </div>
      )}

      {preview.length > 0 && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm">
              <Badge variant="secondary">{validRows.length} valid</Badge>
              {invalidCount > 0 && (
                <Badge variant="destructive">{invalidCount} invalid</Badge>
              )}
              <span className="text-xs text-muted-foreground">
                Showing first {Math.min(preview.length, 50)} of {preview.length}{" "}
                rows
              </span>
            </div>

            <Button
              type="button"
              disabled={validRows.length === 0 || importing}
              onClick={handleImport}
              className="gap-1.5 bg-emerald-600 text-white hover:bg-emerald-700"
            >
              {importing ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Upload className="size-4" />
              )}
              Import {validRows.length} Valid Products
            </Button>
          </div>

          <div className="max-h-96 overflow-auto rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Row</TableHead>
                  <TableHead>Name</TableHead>
                  <TableHead>Company</TableHead>
                  <TableHead>GST</TableHead>
                  <TableHead>Pack</TableHead>
                  <TableHead>Schedule</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {preview.slice(0, 50).map((row) => (
                  <TableRow key={row.rowNumber}>
                    <TableCell className="text-xs text-muted-foreground">
                      #{row.rowNumber}
                    </TableCell>
                    <TableCell className="font-medium">
                      {row.data.name || "—"}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {row.data.company || "—"}
                    </TableCell>
                    <TableCell className="text-xs">
                      {row.data.gst_percent}%
                    </TableCell>
                    <TableCell className="text-xs">
                      {row.data.pack_size} {row.data.unit}
                    </TableCell>
                    <TableCell className="text-xs">
                      {row.data.schedule}
                    </TableCell>
                    <TableCell>
                      {row.valid ? (
                        <Badge
                          variant="secondary"
                          className="bg-emerald-100 text-emerald-800 text-xs"
                        >
                          Ready
                        </Badge>
                      ) : (
                        <span className="text-xs text-destructive">
                          {row.error}
                        </span>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </div>
      )}
    </div>
  );
}

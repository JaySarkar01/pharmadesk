"use client";

import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import * as XLSX from "xlsx";

export interface ExportColumn {
  key: string;
  header: string;
  align?: "left" | "right";
  width?: number;
}

export type ExportRow = Record<string, string | number | null | undefined>;

export interface ExportOptions {
  filename: string;
  sheetName?: string;
  title: string;
  subtitle?: string;
  storeName?: string;
  columns: ExportColumn[];
  rows: ExportRow[];
  summaryRows?: ExportRow[];
  orientation?: "portrait" | "landscape";
}

function formatCellValue(val: string | number | null | undefined): string {
  if (val === null || val === undefined) return "";
  if (typeof val === "number") {
    return Number.isInteger(val) ? String(val) : val.toFixed(2);
  }
  return String(val);
}

export function exportToExcel(options: ExportOptions) {
  const {
    filename,
    sheetName = "Report",
    title,
    subtitle,
    storeName,
    columns,
    rows,
    summaryRows = [],
  } = options;

  const sheetData: Array<Array<string | number>> = [];
  if (storeName) {
    sheetData.push([storeName]);
  }
  sheetData.push([title]);
  if (subtitle) {
    sheetData.push([subtitle]);
  }
  sheetData.push([]);

  sheetData.push(columns.map((c) => c.header));

  for (const row of rows) {
    sheetData.push(
      columns.map((c) => {
        const val = row[c.key];
        if (val === null || val === undefined) return "";
        return typeof val === "number" ? Math.round(val * 100) / 100 : String(val);
      })
    );
  }

  if (summaryRows.length > 0) {
    for (const sRow of summaryRows) {
      sheetData.push(
        columns.map((c) => {
          const val = sRow[c.key];
          if (val === null || val === undefined) return "";
          return typeof val === "number" ? Math.round(val * 100) / 100 : String(val);
        })
      );
    }
  }

  const ws = XLSX.utils.aoa_to_sheet(sheetData);
  ws["!cols"] = columns.map((c) => ({
    wch: c.width ?? Math.max(c.header.length + 4, 14),
  }));

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, sheetName.slice(0, 31));
  const safeName = filename.endsWith(".xlsx") ? filename : `${filename}.xlsx`;
  XLSX.writeFile(wb, safeName);
}

export function exportToPdf(options: ExportOptions) {
  const {
    filename,
    title,
    subtitle,
    storeName = "PharmaDesk",
    columns,
    rows,
    summaryRows = [],
    orientation,
  } = options;

  const resolvedOrientation =
    orientation ?? (columns.length > 6 ? "landscape" : "portrait");

  const doc = new jsPDF({
    orientation: resolvedOrientation,
    unit: "pt",
    format: "a4",
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  let startY = 38;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(13);
  doc.setTextColor(15, 23, 42);
  doc.text(storeName, 36, startY);
  startY += 16;

  doc.setFontSize(11);
  doc.text(title, 36, startY);
  startY += 14;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  const generatedText = `Generated: ${new Date().toLocaleString("en-IN")}`;
  doc.text(subtitle ? `${subtitle}  |  ${generatedText}` : generatedText, 36, startY);
  startY += 12;

  const head = [columns.map((c) => c.header)];
  const body = rows.map((row) =>
    columns.map((c) => formatCellValue(row[c.key]))
  );
  const foot = summaryRows.map((row) =>
    columns.map((c) => formatCellValue(row[c.key]))
  );

  const columnStyles: Record<number, { halign?: "left" | "right" | "center" }> = {};
  columns.forEach((col, idx) => {
    if (col.align === "right") {
      columnStyles[idx] = { halign: "right" };
    }
  });

  autoTable(doc, {
    startY,
    head,
    body,
    foot: foot.length > 0 ? foot : undefined,
    margin: { left: 36, right: 36, bottom: 36 },
    theme: "grid",
    styles: {
      fontSize: columns.length > 8 ? 7.5 : 8.5,
      cellPadding: 4,
      overflow: "linebreak",
      textColor: [15, 23, 42],
    },
    headStyles: {
      fillColor: [16, 185, 129],
      textColor: [255, 255, 255],
      fontStyle: "bold",
    },
    footStyles: {
      fillColor: [241, 245, 249],
      textColor: [15, 23, 42],
      fontStyle: "bold",
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    columnStyles,
    didDrawPage: () => {
      const pageCount = doc.getNumberOfPages();
      const current = doc.getCurrentPageInfo().pageNumber;
      doc.setFontSize(8);
      doc.setTextColor(100, 116, 139);
      doc.text(
        `Page ${current} of ${pageCount}`,
        pageWidth - 36,
        doc.internal.pageSize.getHeight() - 18,
        { align: "right" }
      );
    },
  });

  const safeName = filename.endsWith(".pdf") ? filename : `${filename}.pdf`;
  doc.save(safeName);
}

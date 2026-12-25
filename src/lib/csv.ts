const SEPARATOR = ";";

/** Sel yang diawali karakter ini bisa dijalankan sebagai rumus oleh aplikasi spreadsheet. */
const FORMULA_START = /^\s*[=+\-@\t\r]/;

function csvCell(value: string): string {
  const safe = FORMULA_START.test(value) ? `'${value}` : value;
  return /[";\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

/** CSV dengan BOM dan pemisah titik koma, supaya langsung terbaca di Excel berbahasa Indonesia. */
export function toCsv(rows: string[][]): string {
  return `\uFEFF${rows.map((row) => row.map(csvCell).join(SEPARATOR)).join("\r\n")}\r\n`;
}

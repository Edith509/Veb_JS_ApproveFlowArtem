const FORMULA_PREFIX = /^[=+\-@]/;

export function sanitizeCsvValue(raw: unknown): string {
  if (raw === null || raw === undefined) {
    return '';
  }

  let value = String(raw);
  // Protect against CSV formula injection (Excel / Calc / Sheets)
  if (FORMULA_PREFIX.test(value)) {
    value = `'${value}`;
  }

  if (/[",\r\n]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }

  return value;
}

export function formatCsvRow(values: unknown[]): string {
  return `${values.map(sanitizeCsvValue).join(',')}\r\n`;
}

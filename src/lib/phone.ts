/**
 * Phone numbers are always kept as text, never as numbers, so a leading 0 is never lost.
 *
 * Some shop phones were saved without their leading 0 (for example "2055988559 / 2059688455"
 * instead of "02055988559 / 02059688455"). `normalizeLaoPhone` puts the 0 back on each Lao number
 * in the text that is missing it, and leaves everything else exactly as typed:
 *   - mobile 020:   20 + 8 digits (spaces or dashes allowed: "20 5598 8559") -> 0 + number
 *   - mobile 030:   30 + 7 digits                                            -> 0 + number
 *   - landline 0xx: area code 21-89 + 6 digits (8 digits in all)             -> 0 + number
 * A number that already starts with 0, or comes after +856 / 856, is not touched.
 */
const MISSING_ZERO =
  /(?<![\d+])(?<!856[ -]?)(20[ -]?\d{4}[ -]?\d{4}|30\d{7}|[2-8][1-9]\d{6})(?![\d])/g;

export function normalizeLaoPhone(value: unknown): string {
  if (value === null || value === undefined) return '';
  return String(value).replace(MISSING_ZERO, '0$1');
}

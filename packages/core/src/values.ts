import type { XmlNode } from "./types";
import { trimmed } from "./tree";

/** Amounts are compared as whole numbers of 0.00001, never as floating point. */
const SCALE = 5;
const MAX_DIGITS = 18;

export interface Amount {
  readonly units: bigint;
  /** Decimal places as written, so "10.500" has three. */
  readonly decimals: number;
}

export function parseAmount(text: string): Amount | undefined {
  const match = /^([+-]?)(\d*)(?:\.(\d*))?$/.exec(text);
  if (!match) return undefined;
  const [, sign = "", whole = "", fraction = ""] = match;
  if (whole === "" && fraction === "") return undefined;
  const significantWhole = whole.replace(/^0+/, "");
  const significantFraction = fraction.replace(/0+$/, "");
  if (significantFraction.length > SCALE) return undefined;
  if (significantWhole.length + significantFraction.length > MAX_DIGITS) return undefined;
  const units = BigInt(`${significantWhole || "0"}${significantFraction.padEnd(SCALE, "0")}`);
  return { units: sign === "-" ? -units : units, decimals: fraction.length };
}

export function amountOf(node: XmlNode | undefined): Amount | undefined {
  return node ? parseAmount(trimmed(node)) : undefined;
}

export function currencyOf(node: XmlNode | undefined): string | undefined {
  return node?.attributes["Ccy"];
}

function isRealDate(year: number, month: number, day: number): boolean {
  if (month < 1 || month > 12 || day < 1) return false;
  const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  const lengths = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  return day <= (lengths[month - 1] ?? 0);
}

const ZONE = "(?:Z|[+-](?:0\\d|1[0-3]):[0-5]\\d|[+-]14:00)?";
const DATE = new RegExp(`^(\\d{4})-(\\d{2})-(\\d{2})${ZONE}$`);
const DATE_TIME = new RegExp(
  `^(\\d{4})-(\\d{2})-(\\d{2})T(?:(?:[01]\\d|2[0-3]):[0-5]\\d:[0-5]\\d(?:\\.\\d+)?|24:00:00(?:\\.0+)?)${ZONE}$`,
);

function dateFrom(pattern: RegExp, text: string): string | undefined {
  const match = pattern.exec(text);
  if (!match) return undefined;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  return isRealDate(year, month, day) ? `${match[1]}-${match[2]}-${match[3]}` : undefined;
}

/** Returns YYYY-MM-DD, or undefined if the text is not a real calendar date. */
export const parseDate = (text: string): string | undefined => dateFrom(DATE, text);

/** Returns the YYYY-MM-DD part of a valid date and time. */
export const parseDateTime = (text: string): string | undefined => dateFrom(DATE_TIME, text);

/** Day count for comparing two YYYY-MM-DD dates (civil calendar algorithm). */
export function dayNumber(date: string): number {
  const [year = 0, month = 0, day = 0] = date.split("-").map(Number);
  const y = month <= 2 ? year - 1 : year;
  const era = Math.floor(y / 400);
  const yearOfEra = y - era * 400;
  const dayOfYear = Math.floor((153 * (month + (month > 2 ? -3 : 9)) + 2) / 5) + day - 1;
  const dayOfEra =
    yearOfEra * 365 + Math.floor(yearOfEra / 4) - Math.floor(yearOfEra / 100) + dayOfYear;
  return era * 146_097 + dayOfEra;
}

/** ISO 7064 mod 97-10: move four characters to the end, letters become 10 to 35, remainder must be 1. */
export function ibanRemainder(iban: string): number {
  const rearranged = (iban.slice(4) + iban.slice(0, 4)).toUpperCase();
  let remainder = 0;
  for (const character of rearranged) {
    const value = parseInt(character, 36);
    remainder = (remainder * (value > 9 ? 100 : 10) + value) % 97;
  }
  return remainder;
}

/** A code we may repeat to a model. Anything that is not a short code is described, not quoted. */
export function safeCode(value: string): string {
  return /^[A-Z]{3,4}$/.test(value) ? value : `not shown (${value.length} characters)`;
}

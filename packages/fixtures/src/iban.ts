/**
 * Makes a synthetic IBAN with correct check digits.
 *
 * Deliberately separate from the validator's checksum code, and written another way
 * (one large number instead of digit by digit), so a mistake in one is not copied to the other.
 */
export function makeIban(country: string, bban: string): string {
  const digits = [...`${bban}${country}00`]
    .map((c) => (/\d/.test(c) ? c : String(c.charCodeAt(0) - 55)))
    .join("");
  const check = 98n - (BigInt(digits) % 97n);
  return `${country}${String(check).padStart(2, "0")}${bban}`;
}

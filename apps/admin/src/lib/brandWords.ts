/** Some source names stored in the database still carry the working name. Staff read the brand. */
export function brandWords(s: string): string {
  return s.replace(/\bTonightly\b/g, "Plansy");
}

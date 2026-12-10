/**
 * Phone numbers as people type them in Kenya ("0712 345 678", "712345678", "+254 712 345 678")
 * turned into the international form the API expects. The reading itself is the one shared
 * reader in `@tonightly/contracts` (plan/17 T49), so sign-in, contacts and M-Pesa agree.
 * Kenya first (plan/01 6.1: codes go only to the countries in SMS_COUNTRIES); a number typed
 * with its own "+" country code is kept as typed.
 */
import { DEFAULT_COUNTRY, formatPhone, normalisePhone } from "@tonightly/contracts";

export { DEFAULT_COUNTRY, formatPhone, normalisePhone };

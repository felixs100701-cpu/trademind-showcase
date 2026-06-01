/**
 * Validate lot sizes per instrument type.
 * Prevents accidental oversized trades (e.g. 100 lots of gold instead of 0.01).
 *
 * Extracted from the TMI production codebase (src/lib/validateLotSize.ts).
 */

export interface LotValidation {
  valid: boolean;
  warning?: string;
  suggestion?: number;
}

export function validateLotSize(symbol: string, size: number): LotValidation {
  const s = symbol.toUpperCase().replace(/[^A-Z0-9]/g, "");

  // Metals (micro lots): XAUUSD/XAGUSD 0.01 = 1 oz, up to ~10 lots is reasonable.
  if (["XAUUSD", "GOLD", "XAGUSD", "SILVER", "XAUEUR", "XPTUSD"].includes(s)) {
    if (size > 10) {
      return {
        valid: false,
        warning: `Gold lot size ${size} is unusually large. Standard range: 0.01 to 10 lots (${(size * 100).toFixed(0)} oz).`,
        suggestion: Math.min(size / 100, 10),
      };
    }
    if (size < 0.001) {
      return { valid: false, warning: `Lot size too small: ${size} (minimum: 0.001 = 0.1 oz)` };
    }
    return { valid: true };
  }

  // Forex (standard lots): 0.01 to 100 is typical.
  if (s.length === 6 && (s.includes("USD") || s.includes("EUR") || s.includes("GBP") || s.includes("JPY"))) {
    if (size > 100) {
      return { valid: false, warning: `Forex lot size ${size} exceeds typical range. Standard: 0.01 to 100 lots.` };
    }
    if (size < 0.01) {
      return { valid: false, warning: `Lot size too small: ${size} (minimum: 0.01 micro lot)` };
    }
    return { valid: true };
  }

  // Oil (standard lots, 0.01 to 50 typical).
  if (["USOIL", "UKOIL", "WTI", "BRENT", "NATGAS"].includes(s)) {
    if (size > 50) {
      return { valid: false, warning: `Oil lot size ${size} is unusually large. Standard: 0.01 to 50 lots.` };
    }
    if (size < 0.01) {
      return { valid: false, warning: `Lot size too small: ${size} (minimum: 0.01)` };
    }
    return { valid: true };
  }

  // Indices (0.01 to 10 typical).
  if (["NAS100", "US500", "US30", "GER40", "UK100", "FRA40", "JPN225"].includes(s)) {
    if (size > 10) {
      return { valid: false, warning: `Index lot size ${size} is unusually large. Standard: 0.01 to 10 lots.` };
    }
    if (size < 0.001) {
      return { valid: false, warning: `Lot size too small: ${size} (minimum: 0.001)` };
    }
    return { valid: true };
  }

  // Crypto (0.001 to 100 typical).
  if (["BTCUSD", "ETHUSD", "XRPUSD", "SOLUSD", "BNBUSD"].includes(s)) {
    if (size > 100) {
      return { valid: false, warning: `Crypto lot size ${size} is unusually large. Standard: 0.001 to 100.` };
    }
    if (size < 0.001) {
      return { valid: false, warning: `Lot size too small: ${size} (minimum: 0.001)` };
    }
    return { valid: true };
  }

  // Default: allow 0.001 to 100 for unknown symbols.
  if (size < 0.001 || size > 100) {
    return { valid: false, warning: `Lot size ${size} outside typical range (0.001 to 100)` };
  }

  return { valid: true };
}

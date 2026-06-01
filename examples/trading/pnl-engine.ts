/**
 * Instrument-accurate PnL calculation.
 *
 * Extracted from the TMI production codebase (src/lib/calcPnl.ts).
 * Handles forex, metals, energy, indices, crypto, individual stocks and futures,
 * each with the correct contract/lot multiplier.
 */

type Direction = "LONG" | "SHORT";

/**
 * Returns the contract/pip value multiplier for a given symbol.
 * This is what 1 lot movement of 1 price unit is worth in USD.
 */
function getLotMultiplier(symbol: string): number {
  const s = symbol.toUpperCase().replace(/[^A-Z0-9]/g, "");

  // Metals
  if (s === "XAUUSD" || s === "GOLD" || s === "XAUEUR" || s === "XAUGBP") return 100; // 1 lot = 100 troy oz
  if (s === "XAGUSD" || s === "SILVER" || s === "XAGEUR") return 5000; // 1 lot = 5,000 troy oz
  if (s === "XPTUSD" || s === "PLATINUM") return 100;
  if (s === "XPDUSD" || s === "PALLADIUM") return 100;

  // Energy
  if (s === "USOIL" || s === "WTI" || s === "CL" || s === "CRUDE") return 1000; // 1 lot = 1,000 barrels
  if (s === "UKOIL" || s === "BRENT" || s === "BRENTOIL") return 1000;
  if (s === "NATGAS" || s === "NG") return 10000; // 1 lot = 10,000 MMBtu

  // US indices (contract size 1)
  if (["NAS100", "US100", "NASDAQ", "NDX", "NQ", "NAS100CASH", "US100CASH"].includes(s)) return 1;
  if (["US500", "SPX500", "SP500", "SPX", "ES", "US500CASH"].includes(s)) return 1;
  if (["US30", "DJ30", "DOW", "YM", "US30CASH"].includes(s)) return 1;
  if (["US2000", "RTY", "US2000CASH"].includes(s)) return 1;
  if (s === "VIX") return 100;

  // European indices
  if (["GER40", "DAX", "DAX40", "DE40", "GER30", "GER40CASH"].includes(s)) return 1;
  if (["UK100", "FTSE", "FTSE100", "UK100CASH"].includes(s)) return 10;
  if (["FRA40", "CAC40", "CAC", "FRA40CASH"].includes(s)) return 10;
  if (["EU50", "EURO50", "EUSTX50", "EU50CASH"].includes(s)) return 10;
  if (["SPA35", "IBEX35"].includes(s)) return 10;
  if (["ITA40", "FTMIB"].includes(s)) return 10;
  if (["SUI20", "SMI"].includes(s)) return 10;

  // Asian / other indices
  if (["JPN225", "NIKKEI", "NI225", "JP225CASH"].includes(s)) return 100;
  if (["AUS200", "ASX200", "AUS200CASH"].includes(s)) return 10;
  if (["HK50", "HSI", "HK50CASH"].includes(s)) return 10;
  if (["CHN50", "CN50"].includes(s)) return 10;

  // Crypto (1 lot = 1 coin)
  if (s.startsWith("BTC") || s === "BITCOIN") return 1;
  if (s.startsWith("ETH") || s === "ETHEREUM") return 1;
  if (s.startsWith("XRP")) return 1;
  if (s.startsWith("SOL")) return 1;
  if (s.startsWith("BNB")) return 1;
  if (s.startsWith("ADA")) return 1;
  if (s.startsWith("DOT")) return 1;
  if (s.startsWith("LTC")) return 1;
  if (s.startsWith("AVAX")) return 1;
  if (s.startsWith("LINK")) return 1;

  // Individual stocks (1 lot = 1 share)
  if (
    ["AAPL", "TSLA", "NVDA", "AMZN", "GOOGL", "GOOG", "META", "MSFT", "NFLX", "AMD", "INTC", "BABA", "UBER", "SPOT", "PYPL"].includes(s)
  )
    return 1;

  // Forex (standard lot = 100,000 units)
  const majorCurrencies = ["USD", "EUR", "GBP", "JPY", "CHF", "AUD", "NZD", "CAD"];
  const looksLikeForex = s.length === 6 && majorCurrencies.some((c) => s.includes(c));
  if (looksLikeForex) return 100000;

  // Unknown symbol: no multiplier (raw price diff * lots)
  return 1;
}

/**
 * Calculate PnL in USD using instrument-accurate lot multipliers.
 */
export function calcPnl(
  symbol: string,
  direction: Direction,
  entryPrice: number,
  exitPrice: number,
  size: number, // lots
  fees = 0
): number {
  const multiplier = getLotMultiplier(symbol);
  const priceDiff = direction === "LONG" ? exitPrice - entryPrice : entryPrice - exitPrice;

  // For USD/XXX pairs (e.g. USDJPY), profit is in the quote currency, convert back to USD.
  const s = symbol.toUpperCase().replace(/[^A-Z0-9]/g, "");
  const isUsdBase = s.startsWith("USD") && s.length === 6 && multiplier === 100000;

  let raw: number;
  if (isUsdBase) {
    raw = (priceDiff / exitPrice) * size * multiplier;
  } else {
    raw = priceDiff * size * multiplier;
  }

  return raw - fees;
}

/**
 * Calculate PnL for futures trades.
 *   Long:  ((exitPrice - entryPrice) / tickSize) * tickValue * contracts
 *   Short: ((entryPrice - exitPrice) / tickSize) * tickValue * contracts
 */
export function calcFuturesPnl(
  direction: Direction,
  entryPrice: number,
  exitPrice: number,
  contracts: number,
  tickSize: number,
  tickValue: number,
  fees = 0
): number {
  const priceDiff = direction === "LONG" ? exitPrice - entryPrice : entryPrice - exitPrice;
  const ticks = priceDiff / tickSize;
  const raw = ticks * tickValue * contracts;
  return raw - fees;
}

export function calcStatus(pnl: number): "WIN" | "LOSS" | "BREAKEVEN" {
  if (pnl > 0) return "WIN";
  if (pnl < 0) return "LOSS";
  return "BREAKEVEN";
}

/** Infinite Spark sale window (UI only — on-chain fee via owner setFee). */

/** Restarted 2026-12-26 — remains active until disabled in code. */
export const INFINITE_SPARK_SALE_START_MS = Date.parse("2026-12-26T00:00:00+05:30");
export const INFINITE_SPARK_SALE_END_MS = Number.POSITIVE_INFINITY;

/** Regular Infinite Spark price shown in the shop (USDT/USDC). */
export const INFINITE_SPARK_NORMAL_USDT = 0.2;
export const INFINITE_SPARK_SALE_USDT = 0.1;

export const INFINITE_SPARK_SALE_POSTER = "/infinite-spark-sale.jpg?v=4";
export const INFINITE_SPARK_SALE_PROMO_ID = "infiniteSparkSale:2026-12-26:open";

export function isInfiniteSparkSaleLive(now = Date.now()): boolean {
  return (
    now >= INFINITE_SPARK_SALE_START_MS && now < INFINITE_SPARK_SALE_END_MS
  );
}

export function formatInfiniteSparkUsdt(amount: number): string {
  return amount.toFixed(2);
}

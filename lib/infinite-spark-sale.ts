/** Infinite Spark sale window (UI only — on-chain fee via owner setFee). */

/** Previous open-ended campaign; ended so the half-off UI is off. */
export const INFINITE_SPARK_SALE_START_MS = Date.UTC(2026, 10, 22);
export const INFINITE_SPARK_SALE_END_MS = Date.UTC(2026, 11, 1);

/** Regular Infinite Spark price shown in the shop (USDT/USDC). */
export const INFINITE_SPARK_NORMAL_USDT = 0.2;
export const INFINITE_SPARK_SALE_USDT = 0.05;

export const INFINITE_SPARK_SALE_POSTER = "/infinite-spark-sale.jpg?v=3";
export const INFINITE_SPARK_SALE_PROMO_ID = "infiniteSparkSale:2026-11-22:open";

export function isInfiniteSparkSaleLive(now = Date.now()): boolean {
  return (
    now >= INFINITE_SPARK_SALE_START_MS && now < INFINITE_SPARK_SALE_END_MS
  );
}

export function formatInfiniteSparkUsdt(amount: number): string {
  return amount.toFixed(2);
}

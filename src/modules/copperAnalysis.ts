import type { PricePoint } from "./CopperData";
import { copperdb, type CopperDb } from "./copperdb";

/** Number of price points (trading days) used for each summary window. */
export const WEEK_DAYS = 7;
export const MONTH_DAYS = 30;

export interface PriceStats {
    /** Number of price points the stats were computed from. */
    count: number;
    /** Oldest point in the window. */
    start: PricePoint;
    /** Newest point in the window. */
    end: PricePoint;
    high: number;
    low: number;
    mean: number;
    /** Absolute change over the window (end - start). */
    changeAbs: number;
    /** Percentage change over the window, relative to the start price. */
    changePct: number;
}

/**
 * Computes summary statistics for a chronological (oldest-first) series of
 * price points. Returns undefined for an empty series.
 */
export function analyzePrices(points: PricePoint[]): PriceStats | undefined {
    if (points.length === 0) return undefined;

    const values = points.map(p => p.valor);
    const start = points[0]!;
    const end = points[points.length - 1]!;

    const high = Math.max(...values);
    const low = Math.min(...values);
    const mean = values.reduce((sum, v) => sum + v, 0) / values.length;
    const changeAbs = end.valor - start.valor;
    const changePct = start.valor !== 0 ? (changeAbs / start.valor) * 100 : 0;

    return { count: points.length, start, end, high, low, mean, changeAbs, changePct };
}

/** Percentage change across a chronological series (0 if it can't be computed). */
export function trendPct(points: PricePoint[]): number {
    return analyzePrices(points)?.changePct ?? 0;
}

/** Mean price across a series (0 for an empty series). */
export function meanPrice(points: PricePoint[]): number {
    if (points.length === 0) return 0;
    return points.reduce((sum, p) => sum + p.valor, 0) / points.length;
}

export function highPrice(points: PricePoint[]): number {
    return points.length === 0 ? 0 : Math.max(...points.map(p => p.valor));
}

export function lowPrice(points: PricePoint[]): number {
    return points.length === 0 ? 0 : Math.min(...points.map(p => p.valor));
}

// --- Database-backed convenience helpers ---------------------------------

/** Summary stats over roughly the last week of stored prices. */
export function weeklyStats(db: CopperDb = copperdb): PriceStats | undefined {
    return analyzePrices(db.getRecentPrices(WEEK_DAYS));
}

/** Summary stats over roughly the last month of stored prices. */
export function monthlyStats(db: CopperDb = copperdb): PriceStats | undefined {
    return analyzePrices(db.getRecentPrices(MONTH_DAYS));
}

/** Weekly trend as a percentage number. */
export function weeklyTrend(db: CopperDb = copperdb): number {
    return trendPct(db.getRecentPrices(WEEK_DAYS));
}

/** Monthly trend as a percentage number. */
export function monthlyTrend(db: CopperDb = copperdb): number {
    return trendPct(db.getRecentPrices(MONTH_DAYS));
}

import { describe, expect, test } from "bun:test";
import {
    analyzePrices,
    trendPct,
    meanPrice,
    highPrice,
    lowPrice,
} from "../src/modules/copperAnalysis";
import type { PricePoint } from "../src/modules/CopperData";

/** Build a chronological series from raw values. */
const series = (...values: number[]): PricePoint[] =>
    values.map((valor, i) => ({ fecha: `2026-01-${String(i + 1).padStart(2, "0")}`, valor }));

describe("analyzePrices", () => {
    test("computes high, low, mean and change across a series", () => {
        const stats = analyzePrices(series(4.0, 4.5, 4.2))!;

        expect(stats.count).toBe(3);
        expect(stats.high).toBe(4.5);
        expect(stats.low).toBe(4.0);
        expect(stats.mean).toBeCloseTo(4.2333, 3);
        // change is measured oldest -> newest (4.0 -> 4.2), not against the high
        expect(stats.changeAbs).toBeCloseTo(0.2, 10);
        expect(stats.changePct).toBeCloseTo(5.0, 6);
        expect(stats.start.valor).toBe(4.0);
        expect(stats.end.valor).toBe(4.2);
    });

    test("returns undefined for an empty series", () => {
        expect(analyzePrices([])).toBeUndefined();
    });

    test("handles a single point without dividing by zero", () => {
        const stats = analyzePrices(series(4.0))!;
        expect(stats.changePct).toBe(0);
        expect(stats.changeAbs).toBe(0);
        expect(stats.high).toBe(4.0);
        expect(stats.low).toBe(4.0);
        expect(stats.mean).toBe(4.0);
    });

    test("reports a negative trend when the price falls", () => {
        expect(analyzePrices(series(5.0, 4.0))!.changePct).toBeCloseTo(-20, 6);
    });
});

describe("scalar helpers", () => {
    test("trendPct mirrors changePct and is 0 for an empty series", () => {
        expect(trendPct(series(4.0, 4.4))).toBeCloseTo(10, 6);
        expect(trendPct([])).toBe(0);
    });

    test("mean/high/low compute correctly and default to 0 when empty", () => {
        expect(meanPrice(series(4, 5, 6))).toBe(5);
        expect(highPrice(series(4, 5, 6))).toBe(6);
        expect(lowPrice(series(4, 5, 6))).toBe(4);

        expect(meanPrice([])).toBe(0);
        expect(highPrice([])).toBe(0);
        expect(lowPrice([])).toBe(0);
    });
});

import { describe, expect, test } from "bun:test";
import {
    getDailyMessage,
    getWeeklyMessage,
    getMonthlyMessage,
    getMarketClosedMessage,
} from "../src/modules/copper_ticker";
import { makeSeries, memDb, utcDate } from "./helpers";
import type { PricePoint } from "../src/modules/CopperData";

const dbWith = (points: PricePoint[]) => {
    const db = memDb();
    db.addPricePoints(points);
    return db;
};

describe("daily message", () => {
    test("shows today's price, change vs. previous close and the 30-day trend", async () => {
        const db = dbWith([
            { fecha: utcDate(1), valor: 4.0 },
            { fecha: utcDate(0), valor: 4.1 },
        ]);

        const msg = await getDailyMessage(db);
        expect(msg).toContain("Daily");
        expect(msg).toContain("$4.10 /lb");
        expect(msg).toContain("▲"); // price rose vs. previous close
        expect(msg).toContain(utcDate(0));
    });

    test("falls back to market-closed when the latest stored price is stale", async () => {
        // Empty price source -> the stale price cannot be refreshed.
        const db = dbWith([{ fecha: "2020-01-01", valor: 4.2 }]);

        const msg = await getDailyMessage(db);
        expect(msg).toContain("Market Closed");
        expect(msg).toContain("$4.20 /lb");
    });

    test("shows a no-data message when there is no history at all", async () => {
        const msg = await getDailyMessage(dbWith([]));
        expect(msg).toContain("No price data is available");
    });
});

describe("weekly and monthly summaries", () => {
    test("weekly summary includes trend, average and high/low over the window", async () => {
        const db = dbWith(makeSeries(7, 4.0, 0.05));

        const msg = await getWeeklyMessage(db);
        expect(msg).toContain("Weekly Summary");
        expect(msg).toContain("over 7 days");
        expect(msg).toContain("Average");
        expect(msg).toContain("High / Low");
    });

    test("monthly summary reports the full window length", async () => {
        const db = dbWith(makeSeries(30, 4.0, 0.01));

        const msg = await getMonthlyMessage(db);
        expect(msg).toContain("Monthly Summary");
        expect(msg).toContain("over 30 days");
    });
});

describe("message formatting", () => {
    test("messages use arrows only: no emoji and no em-dash", async () => {
        const db = dbWith(makeSeries(30, 4.0, 0.01));
        const messages = [
            await getDailyMessage(db),
            await getWeeklyMessage(db),
            await getMonthlyMessage(db),
            await getMarketClosedMessage(db),
        ];

        for (const msg of messages) {
            expect(msg).not.toContain("—"); // em-dash
            // No pictographic emoji (the ▲/▼ trend arrows are geometric shapes, not emoji).
            expect(msg).not.toMatch(/\p{Extended_Pictographic}/u);
        }
    });
});

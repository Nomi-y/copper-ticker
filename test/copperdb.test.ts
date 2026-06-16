import { describe, expect, test } from "bun:test";
import { Database } from "bun:sqlite";
import { CopperDb } from "../src/modules/copperdb";
import { emptySource, makeSource, memDb, utcDate } from "./helpers";

describe("subscriptions", () => {
    test("subscribe adds types and is idempotent", () => {
        const db = memDb();

        expect(db.subscribe("c1", ["daily", "weekly"]).sort()).toEqual(["daily", "weekly"]);
        // "daily" already present, only "monthly" is newly added
        expect(db.subscribe("c1", ["daily", "monthly"])).toEqual(["monthly"]);
        expect(db.getChannelSubscriptions("c1").sort()).toEqual(["daily", "monthly", "weekly"]);
    });

    test("unsubscribe removes only types the channel actually has", () => {
        const db = memDb();
        db.subscribe("c1", ["daily", "weekly"]);

        expect(db.unsubscribe("c1", ["weekly", "monthly"])).toEqual(["weekly"]);
        expect(db.getChannelSubscriptions("c1")).toEqual(["daily"]);
    });

    test("getSubscribers returns the channels for each ticker type", () => {
        const db = memDb();
        db.subscribe("c1", ["daily"]);
        db.subscribe("c2", ["daily", "weekly"]);

        expect(db.getSubscribers("daily").sort()).toEqual(["c1", "c2"]);
        expect(db.getSubscribers("weekly")).toEqual(["c2"]);
        expect(db.getSubscribers("monthly")).toEqual([]);
    });
});

describe("legacy migration", () => {
    test("migrates single-row-per-channel table to daily subscriptions", () => {
        const database = new Database(":memory:");
        // Recreate the OLD schema (channel_id primary key, no ticker_type).
        database.run(
            `CREATE TABLE copper_subscriptions (channel_id TEXT PRIMARY KEY, subscribed_at INTEGER DEFAULT (unixepoch()))`
        );
        database.run(`INSERT INTO copper_subscriptions (channel_id) VALUES ('legacy')`);

        const db = new CopperDb({ database, priceSource: emptySource });

        expect(db.getChannelSubscriptions("legacy")).toEqual(["daily"]);
        // the temporary migration table is cleaned up
        const tables = database
            .query(`SELECT name FROM sqlite_master WHERE type='table'`)
            .all() as { name: string }[];
        expect(tables.map((t) => t.name)).not.toContain("copper_subscriptions_legacy");
    });
});

describe("price history", () => {
    test("addPricePoint upserts and getRecentPrices is chronological + limited", () => {
        const db = memDb();
        db.addPricePoint({ fecha: "2026-01-02", valor: 4.2 });
        db.addPricePoint({ fecha: "2026-01-01", valor: 4.1 });
        db.addPricePoint({ fecha: "2026-01-03", valor: 4.3 });
        db.addPricePoint({ fecha: "2026-01-03", valor: 4.35 }); // same date overwrites

        const recent = db.getRecentPrices(2);
        expect(recent.map((p) => p.fecha)).toEqual(["2026-01-02", "2026-01-03"]);
        expect(recent[1]!.valor).toBe(4.35);
    });

    test("getOffsetPricePoint walks back from the most recent date", () => {
        const db = memDb();
        db.addPricePoints([
            { fecha: "2026-01-01", valor: 4.1 },
            { fecha: "2026-01-02", valor: 4.2 },
            { fecha: "2026-01-03", valor: 4.3 },
        ]);

        expect(db.getOffsetPricePoint(0)?.fecha).toBe("2026-01-03");
        expect(db.getOffsetPricePoint(1)?.fecha).toBe("2026-01-02");
        expect(db.getOffsetPricePoint(5)).toBeUndefined();
    });

    test("loadRecentHistory stores points from the injected price source", async () => {
        const db = memDb(
            makeSource([
                { fecha: "2026-02-01", valor: 4.5 },
                { fecha: "2026-01-31", valor: 4.4 },
            ])
        );

        await db.loadRecentHistory();

        expect(db.getRecentPrices(10).map((p) => p.fecha)).toEqual(["2026-01-31", "2026-02-01"]);
    });
});

describe("getLatestPricePoint freshness", () => {
    test("refreshes from the price source when the stored price is stale", async () => {
        const today = utcDate(0);
        const db = memDb(makeSource([{ fecha: today, valor: 9.99 }]));
        db.addPricePoint({ fecha: "2020-01-01", valor: 4.0 }); // stale

        const latest = await db.getLatestPricePoint();
        expect(latest?.fecha).toBe(today);
        expect(latest?.valor).toBe(9.99);
    });

    test("does not call the price source when today's price is already stored", async () => {
        const today = utcDate(0);
        let calls = 0;
        const db = memDb({
            getCopperData: async () => {
                calls++;
                return makeSource().getCopperData();
            },
        });
        db.addPricePoint({ fecha: today, valor: 4.0 });

        const latest = await db.getLatestPricePoint();
        expect(latest?.valor).toBe(4.0);
        expect(calls).toBe(0);
    });
});

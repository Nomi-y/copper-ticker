import { Database } from "bun:sqlite";
import type { PricePoint } from "./CopperData";
import { PriceClient } from "./copperPrice";
import { isSameDay, lastDayOfMonth } from "date-fns";

export class CopperDb {

    private _db: Database

    constructor() {
        console.log('Initializing Database');

        const db = new Database('copper.db')
        db.run(`
               CREATE TABLE IF NOT EXISTS copper_subscriptions (
                   channel_id TEXT PRIMARY KEY,
                   subscribed_at INTEGER DEFAULT (unixepoch())
               )
               `)

        db.run(`
               CREATE TABLE IF NOT EXISTS copper_hist (
                   date TEXT PRIMARY KEY,
                   usd_per_pound INTEGER
               )
               `)
        this._db = db

        try {
            console.log('Adding recent records...');

            const pricehist = PriceClient.getCopperData().then(p => {
                this.addPricePoints(p.serie)
            })
        } catch (err) {
            console.error(err)
        }

    }

    db() {
        return this._db
    }

    async updateDailyPrice() {
        try {
            const pricehist = await PriceClient.getCopperData();
            const latestPrice = pricehist.serie[0];

            if (latestPrice) {
                this.addPricePoint(latestPrice);
                console.log(`Updated daily price: ${latestPrice.fecha} = ${latestPrice.valor}`);
                return latestPrice
            } else {
                console.warn('No price data received');
            }
        } catch (error) {
            console.error('Failed to update daily price:', error);
        }
    }

    addChannel(channelid: string): boolean {
        try {
            const result = this._db.run(
                'INSERT OR IGNORE INTO copper_subscriptions (channel_id) VALUES (?)',
                [channelid]
            );
            console.log(`Subscribed channel ${channelid}: ${result.changes > 0}`);

            // changes > 0 means a row was inserted, changes === 0 means it already existed
            return result.changes > 0;
        } catch (error) {
            // In case of unexpected error, return false
            console.error('Failed to add channel:', error);
            return false;
        }
    }

    removeChannel(channelid: string): boolean {
        try {
            const result = this._db.run(
                'DELETE FROM copper_subscriptions WHERE channel_id = ?',
                [channelid]
            );

            console.log(`Unsubscribed channel ${channelid}: ${result.changes > 0}`);
            // changes > 0 means a row was deleted, changes === 0 means it didn't exist
            return result.changes > 0;
        } catch (error) {
            // In case of unexpected error, return false
            console.error('Failed to remove channel:', error);
            return false;
        }
    }

    isSubscribed(channelid: string): boolean {
        const result = this._db.query(
            'SELECT COUNT(*) as count FROM copper_subscriptions WHERE channel_id = ?'
        ).get(channelid) as { count: number };

        return result.count > 0;
    }

    getSubscriptions(): string[] {
        const rows = this._db.query(`
        SELECT channel_id FROM copper_subscriptions
    `).all() as { channel_id: string }[];

        return rows.map(row => row.channel_id);
    }


    getPricePoint(dateString: string): PricePoint | undefined {
        const row = this._db.query(`
        SELECT date, usd_per_pound FROM copper_hist WHERE date = ?
    `).get(dateString) as { date: string; usd_per_pound: number } | undefined;

        if (!row) return undefined;

        return {
            fecha: row.date,
            valor: row.usd_per_pound
        };
    }


    addPricePoint(pricePoint: PricePoint) {
        // Option 1: INSERT OR REPLACE (overwrites if exists)
        this._db.run(
            'INSERT OR REPLACE INTO copper_hist (date, usd_per_pound) VALUES (?, ?)',
            [pricePoint.fecha, pricePoint.valor]
        );

        // Option 2: INSERT OR IGNORE (skips if exists)
        // this._db.run(
        //     'INSERT OR IGNORE INTO copper_hist (date, usd_per_pound) VALUES (?, ?)',
        //     [pricePoint.fecha, pricePoint.valor]
        // );

        // Option 3: Explicit upsert (update if exists, insert if not)
        // this._db.run(`
        //     INSERT INTO copper_hist (date, usd_per_pound) VALUES (?, ?)
        //     ON CONFLICT(date) DO UPDATE SET usd_per_pound = excluded.usd_per_pound
        // `, [pricePoint.fecha, pricePoint.valor]);
    }

    async getLatestPricePoint(): Promise<PricePoint | undefined> {
        const row = this._db.query(`
        SELECT date, usd_per_pound FROM copper_hist 
        ORDER BY date DESC LIMIT 1
    `).get() as { date: string; usd_per_pound: number } | undefined;

        if (!row) return undefined;

        const date = parseUTC(row.date)
        const today = new Date()

        const todayUTC = new Date(Date.UTC(
            today.getFullYear(),
            today.getMonth(),
            today.getDate()
        ));

        if (!isSameDay(date, todayUTC)) {
            console.log('Latest price point is out of date.');
            const updated = await this.updateDailyPrice()
            if (!updated) return
            return {
                fecha: updated.fecha,
                valor: updated.valor
            }
        }

        return {
            fecha: row.date,
            valor: row.usd_per_pound
        };
    }

    getOffsetPricePoint(offsetDays: number = 0): PricePoint | undefined {
        const row = this._db.query(`
        SELECT date, usd_per_pound FROM copper_hist 
        ORDER BY date DESC LIMIT 1 OFFSET ?
    `).get(offsetDays) as { date: string; usd_per_pound: number } | undefined;

        if (!row) return undefined;

        return {
            fecha: row.date,
            valor: row.usd_per_pound
        };
    }

    getLast30Days(): PricePoint[] {
        const rows = this._db.query(`
        SELECT date, usd_per_pound FROM copper_hist 
        ORDER BY date DESC 
        LIMIT 30
    `).all() as { date: string; usd_per_pound: number }[];

        return rows.map(row => ({
            fecha: row.date,
            valor: row.usd_per_pound
        })).reverse(); // Reverse to get chronological order
    }

    // For initial population of 30 days of history
    addPricePoints(pricePoints: PricePoint[]) {
        // Use a transaction for better performance
        const insertStmt = this._db.prepare(`
        INSERT OR REPLACE INTO copper_hist (date, usd_per_pound) VALUES (?, ?)
    `);

        const transaction = this._db.transaction((points: PricePoint[]) => {
            for (const point of points) {
                insertStmt.run(point.fecha, point.valor);
            }
        });

        transaction(pricePoints);
    }

    getPriceTrend(): string {
        // Get latest price
        const latest = this._db.query(`
        SELECT usd_per_pound FROM copper_hist 
        ORDER BY date DESC LIMIT 1
    `).get() as { usd_per_pound: number } | undefined;

        if (!latest) return "0.00%";

        // Try to get price from 30 days ago (offset 29)
        let comparisonPrice = this._db.query(`
        SELECT usd_per_pound FROM copper_hist 
        ORDER BY date DESC LIMIT 1 OFFSET 29
    `).get() as { usd_per_pound: number } | undefined;

        // If less than 30 entries, get the oldest available
        if (!comparisonPrice) {
            comparisonPrice = this._db.query(`
            SELECT usd_per_pound FROM copper_hist 
            ORDER BY date ASC LIMIT 1
        `).get() as { usd_per_pound: number } | undefined;
        }

        if (!comparisonPrice) return "0.00%";

        const change = ((latest.usd_per_pound - comparisonPrice.usd_per_pound) / comparisonPrice.usd_per_pound) * 100;
        const sign = change >= 0 ? "▲ +" : "▼ ";

        return `${sign}${change.toFixed(2)}%`;
    }


}

function parseUTC(dateStr: string) {
    const [y, m, d] = dateStr.split('-').map(Number);
    return new Date(Date.UTC(y!, m! - 1, d));
}

export const copperdb = new CopperDb()

import { Database } from "bun:sqlite";
import type { PricePoint } from "./CopperData";
import { PriceClient, type PriceSource } from "./copperPrice";
import { isSameDay } from "date-fns";

/** The kinds of recurring ticker a channel can subscribe to. */
export const TICKER_TYPES = ['daily', 'weekly', 'monthly'] as const;
export type TickerType = (typeof TICKER_TYPES)[number];

export interface CopperDbOptions {
    /** SQLite database to use. Defaults to the file at DATABASE_PATH (or copper.db). */
    database?: Database;
    /** Source of price data. Defaults to the live HTTP PriceClient. */
    priceSource?: PriceSource;
}

export class CopperDb {

    private _db: Database
    private _priceSource: PriceSource

    constructor(options: CopperDbOptions = {}) {
        console.log('Initializing Database');

        this._db = options.database ?? new Database(process.env.DATABASE_PATH || 'copper.db')
        this._priceSource = options.priceSource ?? PriceClient

        this.initSubscriptionsTable()
        this._db.run(`
               CREATE TABLE IF NOT EXISTS copper_hist (
                   date TEXT PRIMARY KEY,
                   usd_per_pound REAL
               )
               `)
    }

    db() {
        return this._db
    }

    /** Fetches recent history from the price source and stores it. */
    async loadRecentHistory() {
        const data = await this._priceSource.getCopperData();
        this.addPricePoints(data.serie);
    }

    /**
     * Creates the subscriptions table, migrating the legacy single-row-per-channel
     * layout (channel_id PRIMARY KEY) to the multi-ticker layout if necessary.
     * Existing channels are carried over as 'daily' subscribers.
     */
    private initSubscriptionsTable() {
        const columns = this._db
            .query(`PRAGMA table_info(copper_subscriptions)`)
            .all() as { name: string }[];
        const tableExists = columns.length > 0;
        const hasTickerType = columns.some(c => c.name === 'ticker_type');

        if (tableExists && !hasTickerType) {
            console.log('Migrating copper_subscriptions to multi-ticker schema...');
            const legacy = this._db
                .query(`SELECT channel_id FROM copper_subscriptions`)
                .all() as { channel_id: string }[];

            this._db.run(`ALTER TABLE copper_subscriptions RENAME TO copper_subscriptions_legacy`);
            this.createSubscriptionsTable();

            const insert = this._db.prepare(
                `INSERT OR IGNORE INTO copper_subscriptions (channel_id, ticker_type) VALUES (?, 'daily')`
            );
            const migrate = this._db.transaction((rows: { channel_id: string }[]) => {
                for (const row of rows) insert.run(row.channel_id);
            });
            migrate(legacy);

            this._db.run(`DROP TABLE copper_subscriptions_legacy`);
        } else {
            this.createSubscriptionsTable();
        }
    }

    private createSubscriptionsTable() {
        this._db.run(`
               CREATE TABLE IF NOT EXISTS copper_subscriptions (
                   channel_id TEXT NOT NULL,
                   ticker_type TEXT NOT NULL,
                   subscribed_at INTEGER DEFAULT (unixepoch()),
                   PRIMARY KEY (channel_id, ticker_type)
               )
               `)
    }

    async updateDailyPrice() {
        try {
            const pricehist = await this._priceSource.getCopperData();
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

    /**
     * Subscribes a channel to the given ticker types. Idempotent — types the
     * channel is already subscribed to are skipped. Returns the types that were
     * newly added.
     */
    subscribe(channelId: string, types: TickerType[]): TickerType[] {
        const insert = this._db.prepare(
            'INSERT OR IGNORE INTO copper_subscriptions (channel_id, ticker_type) VALUES (?, ?)'
        );
        const added: TickerType[] = [];
        const run = this._db.transaction((ts: TickerType[]) => {
            for (const type of ts) {
                if (insert.run(channelId, type).changes > 0) added.push(type);
            }
        });
        run(types);

        console.log(`Subscribed channel ${channelId} to [${added.join(', ')}]`);
        return added;
    }

    /**
     * Unsubscribes a channel from the given ticker types. Returns the types that
     * were actually removed (i.e. the channel was subscribed to them).
     */
    unsubscribe(channelId: string, types: TickerType[]): TickerType[] {
        const remove = this._db.prepare(
            'DELETE FROM copper_subscriptions WHERE channel_id = ? AND ticker_type = ?'
        );
        const removed: TickerType[] = [];
        const run = this._db.transaction((ts: TickerType[]) => {
            for (const type of ts) {
                if (remove.run(channelId, type).changes > 0) removed.push(type);
            }
        });
        run(types);

        console.log(`Unsubscribed channel ${channelId} from [${removed.join(', ')}]`);
        return removed;
    }

    /** All channel IDs subscribed to a given ticker type. */
    getSubscribers(type: TickerType): string[] {
        const rows = this._db
            .query('SELECT channel_id FROM copper_subscriptions WHERE ticker_type = ?')
            .all(type) as { channel_id: string }[];

        return rows.map(row => row.channel_id);
    }

    /** The ticker types a given channel is currently subscribed to. */
    getChannelSubscriptions(channelId: string): TickerType[] {
        const rows = this._db
            .query('SELECT ticker_type FROM copper_subscriptions WHERE channel_id = ?')
            .all(channelId) as { ticker_type: TickerType }[];

        return rows.map(row => row.ticker_type);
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
        this._db.run(
            'INSERT OR REPLACE INTO copper_hist (date, usd_per_pound) VALUES (?, ?)',
            [pricePoint.fecha, pricePoint.valor]
        );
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

    /** The most recent `limit` price points in chronological order (oldest first). */
    getRecentPrices(limit: number): PricePoint[] {
        const rows = this._db.query(`
        SELECT date, usd_per_pound FROM copper_hist
        ORDER BY date DESC
        LIMIT ?
    `).all(limit) as { date: string; usd_per_pound: number }[];

        return rows.map(row => ({
            fecha: row.date,
            valor: row.usd_per_pound
        })).reverse();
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
}

function parseUTC(dateStr: string) {
    const [y, m, d] = dateStr.split('-').map(Number);
    return new Date(Date.UTC(y!, m! - 1, d));
}

export const copperdb = new CopperDb()

// Populate recent history on startup. Skipped under test to avoid network access;
// tests construct their own CopperDb with a stubbed price source.
if (process.env.NODE_ENV !== 'test') {
    console.log('Adding recent records...');
    copperdb.loadRecentHistory()
        .catch(err => console.error('Failed to load initial price history:', err))
}

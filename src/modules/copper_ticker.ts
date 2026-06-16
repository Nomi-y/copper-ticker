import type { Client } from "discord.js";
import { copperdb, CopperDb, type TickerType } from "./copperdb";
import { monthlyStats, weeklyStats } from "./copperAnalysis";
import { sendMessage } from "./messageHelper";

/** Schedules the daily, weekly and monthly tickers. Returns the cron handles. */
export function startCopperTicker(client: Client) {
    // Daily at 08:00 UTC.
    const daily = Bun.cron('0 8 * * *', async () => {
        await broadcast('daily', await getDailyMessage(), client);
    });

    // Weekly on Monday at 08:00 UTC.
    const weekly = Bun.cron('0 8 * * 1', async () => {
        await broadcast('weekly', await getWeeklyMessage(), client);
    });

    // Monthly on the 1st at 08:00 UTC.
    const monthly = Bun.cron('0 8 1 * *', async () => {
        await broadcast('monthly', await getMonthlyMessage(), client);
    });

    return { daily, weekly, monthly };
}

/** Sends a message to every channel subscribed to a given ticker type. */
async function broadcast(type: TickerType, content: string, client: Client) {
    console.log(`Ticking ${type}`);
    const channels = copperdb.getSubscribers(type);

    if (channels.length === 0) {
        console.log(`No channels subscribed to ${type} updates`);
        return;
    }

    for (const channelId of channels) {
        try {
            await sendMessage({ content }, channelId, client);
        } catch (error) {
            console.error(`Failed to send ${type} ticker to ${channelId}:`, error);
        }
    }
}

/**
 * Daily price update. Refreshes the latest price and falls back to the
 * market-closed message when no price is available for today.
 */
export async function getDailyMessage(db: CopperDb = copperdb): Promise<string> {
    // Attempt a refresh, but fall back to the last stored price if it fails or is
    // stale, so we can show "market closed" with the last close rather than
    // pretending we have no data at all.
    const latest = (await db.getLatestPricePoint()) ?? db.getOffsetPricePoint(0);
    if (!latest) return getNoDataMessage();
    if (!isToday(latest.fecha)) return getMarketClosedMessage(db);

    const previous = db.getOffsetPricePoint(1)?.valor ?? latest.valor;
    const dayChange = latest.valor - previous;
    const dayPct = previous !== 0 ? (dayChange / previous) * 100 : 0;
    const month = monthlyStats(db);

    const lines = [
        `## Copper Price · Daily`,
        `\`${latest.fecha}\``,
        ``,
        `**Price**       $${latest.valor.toFixed(2)} /lb`,
        `**Change**      ${fmtPct(dayPct)} (${fmtChange(dayChange)}) vs. previous close`,
    ];
    if (month) lines.push(`**30-Day**      ${fmtPct(month.changePct)}`);

    return lines.join('\n');
}

/** Weekly summary: trend, average and high/low over the last ~7 days. */
export async function getWeeklyMessage(db: CopperDb = copperdb): Promise<string> {
    await db.getLatestPricePoint();
    const week = weeklyStats(db);
    if (!week) return getNoDataMessage();

    return [
        `## Copper Price · Weekly Summary`,
        `\`${week.start.fecha} to ${week.end.fecha}\``,
        ``,
        `**Latest**      $${week.end.valor.toFixed(2)} /lb`,
        `**Change**      ${fmtPct(week.changePct)} over ${week.count} days`,
        `**Average**     $${week.mean.toFixed(2)} /lb`,
        `**High / Low**  $${week.high.toFixed(2)} / $${week.low.toFixed(2)}`,
    ].join('\n');
}

/** Monthly summary: trend, average and high/low over the last ~30 days. */
export async function getMonthlyMessage(db: CopperDb = copperdb): Promise<string> {
    await db.getLatestPricePoint();
    const month = monthlyStats(db);
    if (!month) return getNoDataMessage();

    return [
        `## Copper Price · Monthly Summary`,
        `\`${month.start.fecha} to ${month.end.fecha}\``,
        ``,
        `**Latest**      $${month.end.valor.toFixed(2)} /lb`,
        `**Change**      ${fmtPct(month.changePct)} over ${month.count} days`,
        `**Average**     $${month.mean.toFixed(2)} /lb`,
        `**High / Low**  $${month.high.toFixed(2)} / $${month.low.toFixed(2)}`,
    ].join('\n');
}

/** Shown in place of the daily update when there is no fresh price for today. */
export async function getMarketClosedMessage(db: CopperDb = copperdb): Promise<string> {
    const latest = db.getOffsetPricePoint(0);
    if (!latest) return getNoDataMessage();

    return [
        `## Copper Price · Market Closed`,
        `No new pricing today. Markets are closed.`,
        ``,
        `**Last Close**  $${latest.valor.toFixed(2)} /lb (${latest.fecha})`,
    ].join('\n');
}

function getNoDataMessage(): string {
    return `## Copper Price\nNo price data is available yet. Please try again later.`;
}

/** Sends the current daily snapshot to a single channel (e.g. a subscribe preview). */
export async function tickChannel(channelId: string, client: Client) {
    console.log(`Ticking channel ${channelId}`);
    await sendMessage({ content: await getDailyMessage() }, channelId, client);
}

// --- formatting helpers ---------------------------------------------------

function fmtPct(pct: number): string {
    const arrow = pct >= 0 ? '▲' : '▼';
    const sign = pct >= 0 ? '+' : '';
    return `${arrow} ${sign}${pct.toFixed(2)}%`;
}

function fmtChange(abs: number): string {
    const sign = abs >= 0 ? '+' : '';
    return `${sign}${abs.toFixed(2)}`;
}

function isToday(dateStr: string): boolean {
    const now = new Date();
    const today = `${now.getUTCFullYear()}-${pad(now.getUTCMonth() + 1)}-${pad(now.getUTCDate())}`;
    return dateStr === today;
}

function pad(n: number): string {
    return String(n).padStart(2, '0');
}

import type { Client } from "discord.js";
import { copperdb, type TickerType } from "./copperdb";
import { monthlyStats, weeklyStats } from "./copperAnalysis";
import { sendMessage } from "./messageHelper";

const HEADER = '🔶 Copper';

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
export async function getDailyMessage(): Promise<string> {
    // Attempt a refresh, but fall back to the last stored price if it fails or is
    // stale — that lets us show "market closed" with the last close rather than
    // pretending we have no data at all.
    const latest = (await copperdb.getLatestPricePoint()) ?? copperdb.getOffsetPricePoint(0);
    if (!latest) return getNoDataMessage();
    if (!isToday(latest.fecha)) return getMarketClosedMessage();

    const previous = copperdb.getOffsetPricePoint(1)?.valor ?? latest.valor;
    const dayChange = latest.valor - previous;
    const dayPct = previous !== 0 ? (dayChange / previous) * 100 : 0;
    const month = monthlyStats();

    const lines = [
        `## ${HEADER} — Daily Update (${latest.fecha})`,
        `**$${latest.valor.toFixed(2)}/lb**  ${fmtChange(dayChange)} (${fmtPct(dayPct)}) vs. previous close`,
    ];
    if (month) lines.push(`📈 30-day trend: ${fmtPct(month.changePct)}`);

    return lines.join('\n');
}

/** Weekly summary: trend, average and high/low over the last ~7 days. */
export async function getWeeklyMessage(): Promise<string> {
    await copperdb.getLatestPricePoint();
    const week = weeklyStats();
    if (!week) return getNoDataMessage();

    return [
        `## ${HEADER} — Weekly Summary (${week.start.fecha} → ${week.end.fecha})`,
        `**$${week.end.valor.toFixed(2)}/lb**  ${fmtPct(week.changePct)} over ${week.count} days`,
        `Avg $${week.mean.toFixed(2)} · High $${week.high.toFixed(2)} · Low $${week.low.toFixed(2)}`,
    ].join('\n');
}

/** Monthly summary: trend, average and high/low over the last ~30 days. */
export async function getMonthlyMessage(): Promise<string> {
    await copperdb.getLatestPricePoint();
    const month = monthlyStats();
    if (!month) return getNoDataMessage();

    return [
        `## ${HEADER} — Monthly Summary (${month.start.fecha} → ${month.end.fecha})`,
        `**$${month.end.valor.toFixed(2)}/lb**  ${fmtPct(month.changePct)} over ${month.count} days`,
        `Avg $${month.mean.toFixed(2)} · High $${month.high.toFixed(2)} · Low $${month.low.toFixed(2)}`,
    ].join('\n');
}

/** Shown in place of the daily update when there is no fresh price for today. */
export async function getMarketClosedMessage(): Promise<string> {
    const latest = copperdb.getOffsetPricePoint(0);
    if (!latest) return getNoDataMessage();

    return [
        `## ${HEADER} — Market Closed`,
        `No new pricing today — markets are closed.`,
        `Last close: **$${latest.valor.toFixed(2)}/lb** (${latest.fecha})`,
    ].join('\n');
}

function getNoDataMessage(): string {
    return `## ${HEADER}\nNo price data is available yet. Please try again later.`;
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

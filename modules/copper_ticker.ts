import type { Client } from "discord.js";
import { copperdb } from "./copperdb";
import { getClient } from "..";

export function startCopperTicker(client: Client) {
    const cron = Bun.cron('0 8 * * *', async () => {
        console.log('Ticking copper')

        try {
            const channels = copperdb.getSubscriptions();

            if (channels.length === 0) {
                console.log('No channels subscribed to copper updates');
                return;
            }

            const tickerMsg = await getTickerMessage();

            for (const channelId of channels) {
                try {
                    const channel = await client.channels.fetch(channelId);
                    if (channel && channel.isTextBased() && channel.isSendable()) {
                        await channel.send({ content: tickerMsg });
                        console.log(`Sent copper update to ${channelId}`);
                    }
                } catch (error) {
                    console.error(`Failed to send to ${channelId}:`, error);
                }
            }
        } catch (error) {
            console.error('Error in copper ticker:', error);
        }
    })
    return cron
}

export async function getTickerMessage() {

    const today = copperdb.getLatestPricePoint()
    const priceYesterday = copperdb.getOffsetPricePoint(1)?.valor || 0
    const change = (today?.valor || 0) - priceYesterday;
    const sign = change >= 0 ? '+' : '';
    const trend = copperdb.getPriceTrend();

    return `## Copper Price for ${today?.fecha}
**$${today?.valor.toFixed(2)}/lb ${sign}${change.toFixed(2)}**
Monthly Trend: ${trend}`

}

export async function tickChannel(channelId: string) {
    const client = getClient()
    const channel = await client.channels.fetch(channelId);

    const tickerMsg = await getTickerMessage()

    if (channel && channel.isTextBased() && channel.isSendable()) {
        await channel.send({
            content: tickerMsg
        });
    }
}

function waitUntil8AMCET(): Promise<void> {
    return new Promise((resolve) => {
        const now = new Date();
        const target = new Date();

        target.setUTCHours(7, 0, 0, 0); // CET = UTC+1

        if (now >= target) {
            target.setDate(target.getDate() + 1);
        }

        const delay = target.getTime() - now.getTime();
        setTimeout(resolve, delay);
    });
}

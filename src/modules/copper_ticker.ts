import type { Client } from "discord.js";
import { copperdb } from "./copperdb";
import { getClient } from "..";
import { sendMessage } from "./messageHelper";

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
                    sendMessage({
                        content: tickerMsg
                    }, channelId, client)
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

    const today = await copperdb.getLatestPricePoint()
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
        console.log(`Ticking channel ${channelId}`)
        await channel.send({
            content: tickerMsg
        });
    }
}

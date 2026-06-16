import { ChatInputCommandInteraction, MessageFlags, SlashCommandBuilder } from "discord.js";
import type { BotCommand } from "./BotCommand";
import { copperdb, TICKER_TYPES, type TickerType } from "../modules/copperdb";
import { tickChannel } from "../modules/copper_ticker";

const data = new SlashCommandBuilder()
    .setName('subscribe')
    .setDescription('Subscribe this channel to copper price tickers.')
    .addBooleanOption(o => o.setName('daily').setDescription('Daily price updates'))
    .addBooleanOption(o => o.setName('weekly').setDescription('Weekly summary (Mondays)'))
    .addBooleanOption(o => o.setName('monthly').setDescription('Monthly summary (1st of the month)'))


export const subscribe: BotCommand = {
    data: data,
    execute: async (interaction: ChatInputCommandInteraction) => {
        const channelId = interaction.channelId

        // Pick the explicitly-enabled tickers; with no options given, subscribe to all.
        const requested = TICKER_TYPES.filter(t => interaction.options.getBoolean(t));
        const types: TickerType[] = requested.length > 0 ? requested : [...TICKER_TYPES];

        const added = copperdb.subscribe(channelId, types);
        const already = types.filter(t => !added.includes(t));

        const lines: string[] = [];
        if (added.length > 0) lines.push(`Subscribed this channel to: **${added.join(', ')}**.`);
        if (already.length > 0) lines.push(`Already subscribed to: ${already.join(', ')}.`);
        lines.push('Use `/copper` to get the current price, or `/unsubscribe` to stop updates.');

        await interaction.reply({
            content: lines.join('\n'),
            flags: added.length === 0 ? MessageFlags.Ephemeral : undefined,
        })

        // Show a preview of the current price when newly subscribing to daily updates.
        if (added.includes('daily')) {
            await tickChannel(channelId, interaction.client)
        }
    }
}

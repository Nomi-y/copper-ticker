import { ChatInputCommandInteraction, MessageFlags, SlashCommandBuilder } from "discord.js";
import type { BotCommand } from "./BotCommand";
import { copperdb, TICKER_TYPES, type TickerType } from "../modules/copperdb";

const data = new SlashCommandBuilder()
    .setName('unsubscribe')
    .setDescription('Unsubscribe this channel from copper price tickers.')
    .addBooleanOption(o => o.setName('daily').setDescription('Stop daily price updates'))
    .addBooleanOption(o => o.setName('weekly').setDescription('Stop weekly summaries'))
    .addBooleanOption(o => o.setName('monthly').setDescription('Stop monthly summaries'))


export const unsubscribe: BotCommand = {
    data: data,
    execute: async (interaction: ChatInputCommandInteraction) => {
        const channelId = interaction.channelId
        const current = copperdb.getChannelSubscriptions(channelId);

        if (current.length === 0) {
            await interaction.reply({
                content: `This channel is not subscribed to any copper tickers.
use \`/subscribe\` to start receiving updates.`,
                flags: MessageFlags.Ephemeral
            })
            return
        }

        // Unsubscribe from the explicitly-selected tickers; with no options given,
        // unsubscribe from everything this channel currently receives.
        const requested = TICKER_TYPES.filter(t => interaction.options.getBoolean(t));
        const types: TickerType[] = requested.length > 0 ? requested : current;

        const removed = copperdb.unsubscribe(channelId, types);
        const remaining = copperdb.getChannelSubscriptions(channelId);

        const lines: string[] = [];
        if (removed.length > 0) {
            lines.push(`Unsubscribed this channel from: **${removed.join(', ')}**.`);
        } else {
            lines.push(`This channel was not subscribed to: ${types.join(', ')}.`);
        }
        lines.push(
            remaining.length > 0
                ? `Still subscribed to: ${remaining.join(', ')}.`
                : 'This channel is no longer subscribed to any copper tickers.'
        );

        await interaction.reply({
            content: lines.join('\n'),
            flags: removed.length === 0 ? MessageFlags.Ephemeral : undefined,
        })
    }
}

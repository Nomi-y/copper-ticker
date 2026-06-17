import { ChatInputCommandInteraction, MessageFlags, SlashCommandBuilder } from "discord.js";
import type { BotCommand } from "./BotCommand";
import { copperdb } from "../modules/copperdb";

const data = new SlashCommandBuilder()
    .setName('info')
    .setDescription('Show information about this channel.')


export const info: BotCommand = {
    data: data,
    execute: async (interaction: ChatInputCommandInteraction) => {
        const channelId = interaction.channelId
        const subscriptions = copperdb.getChannelSubscriptions(channelId);

        const lines: string[] = ['**Channel info**'];
        if (subscriptions.length > 0) {
            lines.push(`Subscription status: subscribed to **${subscriptions.join(', ')}**.`);
        } else {
            lines.push('Subscription status: not subscribed to any copper tickers.');
            lines.push('Use `/subscribe` to start receiving updates.');
        }

        await interaction.reply({
            content: lines.join('\n'),
            flags: MessageFlags.Ephemeral,
        })
    }
}

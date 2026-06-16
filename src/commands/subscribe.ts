import { ChatInputCommandInteraction, MessageFlags, SlashCommandBuilder, type CommandInteraction } from "discord.js";
import type { BotCommand } from "./BotCommand";
import { copperdb } from "../modules/copperdb";
import { tickChannel } from "../modules/copper_ticker";

const data = new SlashCommandBuilder()
    .setName('subscribe')
    .setDescription('Subscribe/Unsubscribe this channel for copper price updates.')


export const subscribe: BotCommand = {
    data: data,
    execute: async (interaction: ChatInputCommandInteraction) => {
        const channelid = interaction.channelId

        const exists = copperdb.isSubscribed(channelid)
        if (exists) {
            await interaction.reply({
                content: `This channel is already subscribed to copper price updates.
use \`/copper\` to get the current price.`,
                flags: MessageFlags.Ephemeral
            })
        } else {
            console.log(`Subscribing channel ${channelid}`)
            copperdb.addChannel(channelid)
            await interaction.reply('This channel has been subscribed to copper price updates.')
            await tickChannel(channelid, interaction.client)
        }
    }
}


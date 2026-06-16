import { ChatInputCommandInteraction, MessageFlags, SlashCommandBuilder, type CommandInteraction } from "discord.js";
import type { BotCommand } from "./BotCommand";

const data = new SlashCommandBuilder()
    .setName('unsubscribe')
    .setDescription('Unsubscribe this channel for copper price updates.')


export const unsubscribe: BotCommand = {
    data: data,
    execute: async (interaction: ChatInputCommandInteraction) => {
        const channelid = interaction.channelId

        const exists = copperdb.isSubscribed(channelid)

        if (exists) {
            console.log(`Unsubscribing channel ${channelid}`)
            copperdb.removeChannel(channelid)
            await interaction.reply('This channel has been unsubscribed from copper price updates.')

        } else {

            await interaction.reply({
                content: `This channel is currently not subscribed to copper price updates.
use \`/subscribe\` to get daily updates or \`/copper\` to get the current price.`,
                flags: MessageFlags.Ephemeral
            })
        }
    }
}


import { copperdb } from "../modules/copperdb"; import { tickChannel } from "../modules/copper_ticker";


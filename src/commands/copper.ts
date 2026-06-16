import { ChatInputCommandInteraction, SlashCommandBuilder, type CommandInteraction } from "discord.js";
import type { BotCommand } from "./BotCommand";
import { getTickerMessage, tickChannel } from "../modules/copper_ticker";

const data = new SlashCommandBuilder()
    .setName('copper')
    .setDescription('Get the current price of copper.')


export const copper: BotCommand = {
    data: data,
    execute: async (interaction: ChatInputCommandInteraction) => {
        await interaction.reply({
            content: await getTickerMessage()
        })
    }
}




import { SlashCommandBuilder, type CommandInteraction } from "discord.js";
import type { BotCommand } from "./BotCommand";

const data = new SlashCommandBuilder()
    .setName('ping')
    .setDescription('Ping the bot.')

export const ping: BotCommand = {
    data: data,
    execute: async (interaction: CommandInteraction) => {
        await interaction.reply('Guten Tag.')
    }
}



import { ChatInputCommandInteraction, SlashCommandBuilder } from "discord.js";
import type { BotCommand } from "./BotCommand";
import { getDailyMessage, getWeeklyMessage, getMonthlyMessage } from "../modules/copper_ticker";

const data = new SlashCommandBuilder()
    .setName('copper')
    .setDescription('Get the current price of copper.')
    .addStringOption(option =>
        option
            .setName('period')
            .setDescription('Which summary to show (defaults to the daily price).')
            .addChoices(
                { name: 'Daily', value: 'daily' },
                { name: 'Weekly', value: 'weekly' },
                { name: 'Monthly', value: 'monthly' },
            )
    )


export const copper: BotCommand = {
    data: data,
    execute: async (interaction: ChatInputCommandInteraction) => {
        const period = interaction.options.getString('period') ?? 'daily';

        const content =
            period === 'weekly' ? await getWeeklyMessage() :
            period === 'monthly' ? await getMonthlyMessage() :
            await getDailyMessage();

        await interaction.reply({ content });
    }
}

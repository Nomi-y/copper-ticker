import type { ChatInputCommandInteraction, CommandInteraction, SlashCommandBuilder, SlashCommandOptionsOnlyBuilder, SlashCommandSubcommandsOnlyBuilder } from "discord.js"

type HasToJSON = {
    toJSON: () => any
}

export interface BotCommand {
    data: HasToJSON
    execute(interaction: CommandInteraction): Promise<void>
}

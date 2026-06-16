import type { Client, MessageCreateOptions, MessagePayload } from "discord.js";

export async function sendMessage(
    message: MessageCreateOptions,
    channelId: string,
    client: Client
) {

    const channel = await client.channels.fetch(channelId);
    if (channel && channel.isTextBased() && channel.isSendable()) {
        return await channel.send(message);
    }

}

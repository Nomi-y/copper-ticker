import { env } from 'bun'
import { Client, Events, GatewayIntentBits, REST, Routes } from 'discord.js'
import { commands } from './commands/commands'
import { copperTicker, startCopperTicker } from './modules/copper_ticker'

const TOKEN = process.env.TOKEN
const CLIENT_ID = process.env.CLIENT_ID

if (!TOKEN) throw new Error('TOKEN not set.')
if (!CLIENT_ID) throw new Error('CLIENT_ID not set.')

const rest = new REST({ version: '10' }).setToken(TOKEN)

const client = new Client({
    intents: [
        GatewayIntentBits.Guilds
    ]
})

client.on(Events.ClientReady, ready => {
    console.log(`Client ready as ${ready.user.tag}`);
})

client.on(Events.InteractionCreate, async interaction => {
    if (!interaction.isChatInputCommand()) return
    commands[interaction.commandName]?.execute(interaction)
})


const requestData = Object.values(commands).map(v => v.data.toJSON());

// and deploy your commands!
(async () => {
    try {
        console.log(`Started refreshing ${requestData.length} application (/) commands.`);

        // The put method is used to fully refresh all commands in the guild with the current set
        const data = await rest.put(Routes.applicationCommands(CLIENT_ID), { body: requestData }) as any[];

        console.log(`Successfully reloaded ${data.length} application (/) commands.`);
    } catch (error) {
        // And of course, make sure you catch and log any errors!
        console.error(error);
    }
})();

client.login(TOKEN)

export function getClient() {
    return client
}

const ticker = startCopperTicker(client)

import type { BotCommand } from "./BotCommand";
import { ping } from "./ping";
import { copper } from './copper'
import { subscribe } from "./subscribe";
import { unsubscribe } from "./unsubscribe";

export const commands: Record<string, BotCommand> = {
    ping: ping,
    copper: copper,
    subscribe: subscribe,
    unsubscribe: unsubscribe
}

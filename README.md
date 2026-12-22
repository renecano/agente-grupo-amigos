# Compa, your friend group's agent

A Telegram bot that lives in a group chat and has a memory that belongs to everyone. It keeps track of who owes what, finds the date that works for everybody, organizes plans and remembers what was agreed.

The experiment is an agent that belongs to several people at once instead of just one.

![The demo: a simulated chat and, next to it, what Compa remembers](docs/demo.png)

**Status:** the demo is live. The Telegram bot is written and tested with simulations, but it has not been connected to the real Telegram or Claude. The interface and the bot speak Spanish.

## Try the demo

It is live at **https://agente-grupo-amigos.vercel.app**. To run it on your computer:

```bash
npm install
npm run dev
```

Open http://localhost:3000. It needs no keys or accounts. The demo is a **simulated chat**: the people are made up and the replies come from a rule-based interpreter, with no AI model. The accounts, dates and permissions are the same code the bot uses.

## What changes when the agent has several owners

The model proposes changes and the code decides whether they are valid (`src/nucleo/herramientas.ts`). Every change has a responsible person, who is always whoever wrote the message. If the model wants to record something another person said, it has to cite that message.

| Action | Who can do it |
| --- | --- |
| Say which days I'm free, accept an agreement | Only me |
| Say that I already paid | Me, but the debt only goes down when the recipient confirms |
| Record an expense or create a plan | Anyone |
| Void an expense | Whoever recorded it or whoever paid it |
| See the memory | Anyone in the group |
| Erase the whole memory | A group administrator |

## How it works

```
Telegram → /api/telegram → stores the message → is it addressed to Compa?
                                                  └ yes → Claude ⇄ tools → reply
```

- **`src/nucleo`**: money in cents, dates, permissions and the rule-based interpreter. No network access, so it also runs in the browser.
- **`src/servidor`**: Telegram, Claude and the memory in Redis. Writes are atomic, so two simultaneous messages don't overwrite each other.
- **`src/app`** and **`src/componentes`**: the demo and the bot's routes.

Compa stores the group's messages, but it only replies (and only spends on Claude) when someone mentions it, replies to one of its messages or uses a command. Without `ANTHROPIC_API_KEY`, or once the daily limit is reached, it replies with the rule-based interpreter.

## Put it on Telegram

1. **Create the bot.** In [@BotFather](https://t.me/BotFather), use `/newbot`. Then use `/setprivacy` and choose **Disable**; otherwise the bot only sees messages addressed to it.
2. **Deploy.** Import this repository into [Vercel](https://vercel.com/new). The demo works with no further setup.
3. **Add the memory.** In the Vercel project, open Storage and connect an Upstash Redis database. The variables are added automatically. Keys start with `compa:`, so it can share a database with another project.
4. **Add the bot token** in Vercel as `TELEGRAM_BOT_TOKEN` and redeploy. `ANTHROPIC_API_KEY` and the rest of `.env.example` are optional.
5. **Connect the webhook.** Open `https://your-app.vercel.app/api/conectar`. It tells you whether everything is ready or what is missing.
6. **Add it to the group** and type `/ayuda` (help).

Anyone can add a Telegram bot to their group. To make it work only in yours, put their ids in `CHATS_PERMITIDOS`. `MAX_TURNOS_GRUPO` and `MAX_TURNOS_TOTAL` limit how many times a day Claude is called.

The default model is `claude-opus-5-6`, which requires 30-day data retention at Anthropic. Change it with `ANTHROPIC_MODEL`.

## Tests

```bash
npm test
npm run typecheck
```

They cover splitting expenses without losing cents, settling debts with random data, permissions, repeated deliveries from Telegram, the tool loop with a simulated Claude and the demo's full story.

## Known limits

- It only handles Mexican pesos.
- It remembers the group's last 2,000 messages; accounts, plans and agreements do not expire.
- If someone edits or deletes a message in Telegram, Compa keeps the original.
- The reminder for a plan arrives one day before, around 10 in the morning (central Mexico time).
- Removing the bot from the group does not erase its memory. Use `/borrar_memoria` first.

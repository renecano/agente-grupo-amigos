// Conecta el bot con tu despliegue: npm run webhook -- https://tu-app.vercel.app
// Lee .env.local si existe. Con --ver solo muestra el estado actual.
import { existsSync } from "node:fs";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");
const { TELEGRAM_BOT_TOKEN: token, TELEGRAM_WEBHOOK_SECRET: secreto } = process.env;
const destino = process.argv[2];

if (!token || !destino || (destino !== "--ver" && !secreto)) {
  console.error("Uso: npm run webhook -- https://tu-app.vercel.app\nNecesita TELEGRAM_BOT_TOKEN y TELEGRAM_WEBHOOK_SECRET en .env.local");
  process.exit(1);
}

async function llamar(metodo, cuerpo = {}) {
  const r = await fetch(`https://api.telegram.org/bot${token}/${metodo}`, {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(cuerpo),
  });
  const datos = await r.json();
  if (!datos.ok) throw new Error(`${metodo}: ${datos.description}`);
  return datos.result;
}

if (destino !== "--ver") {
  const url = new URL("/api/telegram", destino);
  if (url.protocol !== "https:") throw new Error("Telegram exige una dirección https");
  await llamar("setWebhook", { url: url.href, secret_token: secreto, allowed_updates: ["message"] });
  await llamar("setMyCommands", {
    commands: [
      { command: "cuentas", description: "Quién le debe a quién" },
      { command: "planes", description: "Planes guardados" },
      { command: "acuerdos", description: "Lo que se acordó" },
      { command: "ayuda", description: "Ejemplos de lo que entiendo" },
      { command: "borrar_memoria", description: "Borrar todo (administradores)" },
    ],
  });
}

const yo = await llamar("getMe");
const info = await llamar("getWebhookInfo");
console.log(`Bot: @${yo.username}\nWebhook: ${info.url || "(ninguno)"}\nPendientes: ${info.pending_update_count}`);
if (info.last_error_message) console.log(`Último error: ${info.last_error_message}`);
if (!yo.can_read_all_group_messages)
  console.log("Ojo: el bot solo ve mensajes dirigidos a él. En @BotFather usa /setprivacy, elige Disable y vuelve a agregarlo al grupo.");

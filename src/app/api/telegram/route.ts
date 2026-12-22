import Anthropic from "@anthropic-ai/sdk";
import { after } from "next/server";
import { almacen } from "@/servidor/almacen";
import { atender } from "@/servidor/atender";
import { config } from "@/servidor/config";
import { mismoSecreto } from "@/servidor/secreto";
import { clienteTelegram, esquemaUpdate } from "@/servidor/telegram";

export const maxDuration = 120;

export async function POST(peticion: Request) {
  const c = config();
  const memoria = almacen();
  if (!c.tokenBot || !c.usuarioBot || !c.secretoWebhook || !memoria) return Response.json({ error: "El bot no está configurado" }, { status: 503 });
  if (!mismoSecreto(peticion.headers.get("x-telegram-bot-api-secret-token"), c.secretoWebhook)) return Response.json({ error: "No autorizado" }, { status: 401 });

  const update = esquemaUpdate.safeParse(await peticion.json().catch(() => null));
  // Un formato desconocido no mejora con reintentos: se acepta y se ignora.
  if (!update.success) return Response.json({ ok: true });

  const deps = {
    ...c,
    almacen: memoria,
    telegram: clienteTelegram(c.tokenBot),
    usuarioBot: c.usuarioBot,
    ...(c.llaveClaude ? { cliente: new Anthropic({ apiKey: c.llaveClaude }) } : {}),
  };
  // Telegram recibe su 200 de inmediato; el turno con Claude puede tardar más.
  after(() => atender(update.data, deps).catch((error) => console.error("update fallido", error)));
  return Response.json({ ok: true });
}

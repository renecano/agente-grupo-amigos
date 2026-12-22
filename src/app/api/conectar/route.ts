import { almacen } from "@/servidor/almacen";
import { config } from "@/servidor/config";
import { secretoWebhook } from "@/servidor/secreto";
import { clienteTelegram, ErrorTelegram } from "@/servidor/telegram";

export const dynamic = "force-dynamic";

/**
 * Conecta el bot con este despliegue y dice qué falta. Es seguro repetirlo y dejarlo
 * abierto: siempre registra el mismo destino (este dominio) y nunca muestra claves.
 */
export async function GET() {
  const c = config();
  const falta: string[] = [];
  if (!c.tokenBot) falta.push("Agrega TELEGRAM_BOT_TOKEN en Vercel y vuelve a desplegar.");
  if (!almacen()) falta.push("Conecta una base Redis en Storage y vuelve a desplegar.");
  if (!c.dominio) falta.push("Falta VERCEL_PROJECT_PRODUCTION_URL; Vercel la define sola en producción.");
  if (!c.tokenBot || !c.dominio || !almacen()) return Response.json({ conectado: false, falta }, { status: 503 });

  try {
    const telegram = clienteTelegram(c.tokenBot);
    const yo = await telegram.yo();
    await telegram.conectar(`https://${c.dominio}/api/telegram`, secretoWebhook(c.tokenBot));
    if (!yo.leeTodo) falta.push("El bot solo ve lo que le dirigen. En @BotFather usa /setprivacy, elige Disable y vuelve a agregarlo al grupo.");
    return Response.json({ conectado: true, bot: `@${yo.usuario}`, contestaCon: c.llaveClaude ? "Claude" : "reglas", falta });
  } catch (error) {
    console.error("no se pudo conectar", error instanceof ErrorTelegram ? error.message : "sin respuesta de Telegram");
    const motivo = error instanceof ErrorTelegram && error.codigo === 401 ? "Telegram no reconoce el token. Revísalo en Vercel." : "Telegram no respondió bien. Inténtalo otra vez.";
    return Response.json({ conectado: false, falta: [motivo] }, { status: 502 });
  }
}

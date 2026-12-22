import { almacen } from "@/servidor/almacen";
import { config } from "@/servidor/config";
import { enviarRecordatorios } from "@/servidor/recordatorios";
import { mismoSecreto } from "@/servidor/secreto";
import { clienteTelegram } from "@/servidor/telegram";

export const maxDuration = 60;

export async function GET(peticion: Request) {
  const c = config();
  const memoria = almacen();
  if (!c.tokenBot || !memoria) return Response.json({ error: "Los recordatorios no están configurados" }, { status: 503 });
  // Sin CRON_SECRET basta con venir del cron de Vercel: el aviso de cada plan sale una sola vez.
  const autorizado = c.secretoCron
    ? mismoSecreto(peticion.headers.get("authorization"), `Bearer ${c.secretoCron}`)
    : peticion.headers.get("user-agent")?.startsWith("vercel-cron/");
  if (!autorizado) return Response.json({ error: "No autorizado" }, { status: 401 });
  return Response.json(await enviarRecordatorios(memoria, clienteTelegram(c.tokenBot), c.zona));
}

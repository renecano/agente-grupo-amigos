import { fechaBonita, hoyEn, sumarDias } from "@/nucleo/fechas";
import { nombreDe, type Estado, type Plan } from "@/nucleo/tipos";
import type { Almacen } from "./almacen";
import type { Telegram } from "./telegram";

function textoRecordatorio(e: Estado, p: Plan): string {
  const tareas = p.tareas.filter((t) => !t.hecha).map((t) => `• ${t.texto}: ${t.responsableId ? nombreDe(e, t.responsableId) : "nadie todavía"}`);
  return [`Mañana es ${p.titulo} (${fechaBonita(p.fecha!)}${p.lugar ? `, en ${p.lugar}` : ""}).`, ...(tareas.length ? ["Falta:", ...tareas] : [])].join("\n");
}

/** Avisa una sola vez de cada plan de mañana. Un grupo con error no detiene a los demás. */
export async function enviarRecordatorios(almacen: Almacen, telegram: Telegram, zona: string, ahora = new Date()) {
  const manana = sumarDias(hoyEn(zona, ahora), 1);
  const toca = (p: Plan) => p.fecha === manana && !p.cancelado && !p.recordado;
  let enviados = 0;
  let fallidos = 0;
  for (const grupo of await almacen.grupos()) {
    try {
      const e = await almacen.leer(grupo);
      for (const p of e.planes.filter(toca)) {
        await telegram.enviar(grupo, textoRecordatorio(e, p));
        await almacen.actualizar(grupo, (actual) => { const x = actual.planes.find((y) => y.id === p.id); if (x) x.recordado = true; });
        enviados++;
      }
    } catch (error) {
      fallidos++;
      console.error("recordatorio fallido", error);
    }
  }
  return { enviados, fallidos };
}

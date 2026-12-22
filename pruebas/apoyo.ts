import { estadoVacio, type Estado, type Mensaje } from "@/nucleo/tipos";
import type { Contexto } from "@/nucleo/herramientas";

export const HOY = "2027-01-04"; // lunes

export function grupo(...nombres: string[]): Estado {
  return { ...estadoVacio("g", "Prueba"), personas: nombres.map((nombre) => ({ id: nombre.toLowerCase(), nombre })) };
}
export const como = (solicitanteId: string, mensajes: Mensaje[] = []): Contexto => ({ solicitanteId, hoy: HOY, mensajes });
export const dicho = (id: string, autorId: string, texto: string): Mensaje => ({ id, autorId, autor: autorId, texto, fecha: "2027-01-03T12:00:00.000Z" });

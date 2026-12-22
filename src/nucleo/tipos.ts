/** Todo el dinero se guarda en centavos enteros. Las fechas son AAAA-MM-DD. */

export interface Persona {
  id: string;
  nombre: string;
  usuario?: string;
  /** Alguien que participa en las cuentas pero todavía no ha escrito en el chat. */
  invitado?: boolean;
}

export interface Gasto {
  id: string;
  concepto: string;
  total: number;
  pagadorId: string;
  partes: Record<string, number>;
  registradoPor: string;
  fecha: string;
  anuladoPor?: string;
}

export interface Pago {
  id: string;
  deId: string;
  aId: string;
  monto: number;
  estado: "pendiente" | "confirmado" | "rechazado";
  fecha: string;
}

export interface Encuesta {
  id: string;
  titulo: string;
  opciones: string[];
  participantes: string[];
  /** respuestas[personaId][fecha] = puede o no puede */
  respuestas: Record<string, Record<string, boolean>>;
}

export interface Tarea {
  id: string;
  texto: string;
  responsableId?: string;
  hecha: boolean;
}

export interface Plan {
  id: string;
  titulo: string;
  fecha?: string;
  lugar?: string;
  tareas: Tarea[];
  cancelado?: boolean;
  recordado?: boolean;
}

export interface Acuerdo {
  id: string;
  texto: string;
  propuestoPor: string;
  aceptadoPor: string[];
  fecha: string;
}

export interface Estado {
  id: string;
  titulo: string;
  personas: Persona[];
  gastos: Gasto[];
  pagos: Pago[];
  encuestas: Encuesta[];
  planes: Plan[];
  acuerdos: Acuerdo[];
  siguiente: number;
}

export interface Mensaje {
  id: string;
  autorId: string;
  autor: string;
  texto: string;
  fecha: string;
}

/** Un error que se le puede explicar tal cual al grupo. */
export class ErrorDeGrupo extends Error {}

export function estadoVacio(id: string, titulo = "Grupo"): Estado {
  return {
    id, titulo, personas: [], gastos: [], pagos: [], encuestas: [], planes: [], acuerdos: [], siguiente: 1,
  };
}

export function nuevoId(estado: Estado, prefijo: string): string {
  return `${prefijo}${estado.siguiente++}`;
}

export function persona(estado: Estado, id: string): Persona {
  const p = estado.personas.find((x) => x.id === id);
  if (!p) throw new ErrorDeGrupo(`No conozco a la persona "${id}" en este grupo.`);
  return p;
}

export const nombreDe = (estado: Estado, id: string) =>
  estado.personas.find((x) => x.id === id)?.nombre ?? "alguien";

/** Alta o actualización de quien acaba de escribir. */
export function registrarPersona(estado: Estado, p: Persona): boolean {
  const actual = estado.personas.find((x) => x.id === p.id);
  if (!actual) {
    estado.personas.push(p);
    return true;
  }
  if (actual.nombre === p.nombre && actual.usuario === p.usuario) return false;
  actual.nombre = p.nombre;
  actual.usuario = p.usuario;
  return true;
}

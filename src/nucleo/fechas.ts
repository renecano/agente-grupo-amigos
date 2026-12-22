import { ErrorDeGrupo, type Encuesta } from "./tipos";

const DIAS = ["domingo", "lunes", "martes", "miercoles", "jueves", "viernes", "sabado"];
const DIAS_BONITOS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

export const normalizar = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

export function hoyEn(zona: string, ahora = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: zona, year: "numeric", month: "2-digit", day: "2-digit" }).format(ahora);
}

const utc = (iso: string) => new Date(`${iso}T00:00:00Z`);
const aIso = (d: Date) => d.toISOString().slice(0, 10);

export function sumarDias(iso: string, n: number): string {
  const d = utc(iso);
  d.setUTCDate(d.getUTCDate() + n);
  return aIso(d);
}

export function validarFecha(iso: string): string {
  const d = /^\d{4}-\d{2}-\d{2}$/.test(iso) ? utc(iso) : new Date(NaN);
  if (Number.isNaN(d.getTime()) || aIso(d) !== iso) throw new ErrorDeGrupo(`"${iso}" no es una fecha válida.`);
  return iso;
}

export function fechaBonita(iso: string): string {
  const d = utc(iso);
  return `${DIAS_BONITOS[d.getUTCDay()]} ${d.getUTCDate()} de ${MESES[d.getUTCMonth()]}`;
}

/**
 * Encuentra fechas escritas en español: "2027-01-09", "sábado 9 de enero",
 * "9 de enero", "mañana", "sábado". Un día suelto es el próximo, sin contar hoy.
 */
export function leerFechas(texto: string, hoy: string): string[] {
  const t = normalizar(texto);
  const patron = new RegExp(
    `(\\d{4}-\\d{2}-\\d{2})|(?:\\b(?:${DIAS.join("|")})\\s+)?\\b(\\d{1,2})\\s+de\\s+(${MESES.join("|")})(?:\\s+(?:de\\s+|del\\s+)?(\\d{4}))?|\\b(hoy|pasado manana|manana)\\b|\\b(${DIAS.join("|")})\\b`,
    "g",
  );
  const salida: string[] = [];
  for (const m of t.matchAll(patron)) {
    if (m[1]) salida.push(validarFecha(m[1]));
    else if (m[2] && m[3]) {
      const mmdd = `${String(MESES.indexOf(m[3]) + 1).padStart(2, "0")}-${m[2].padStart(2, "0")}`;
      let anio = Number(m[4] ?? hoy.slice(0, 4));
      if (!m[4] && `${anio}-${mmdd}` < hoy) anio++;
      salida.push(validarFecha(`${anio}-${mmdd}`));
    } else if (m[5]) salida.push(sumarDias(hoy, m[5] === "hoy" ? 0 : m[5] === "manana" ? 1 : 2));
    else if (m[6]) {
      const falta = (DIAS.indexOf(m[6]) - utc(hoy).getUTCDay() + 7) % 7 || 7;
      salida.push(sumarDias(hoy, falta));
    }
  }
  return [...new Set(salida)];
}

export interface ResultadoFecha { fecha: string; si: string[]; no: string[]; faltan: string[] }

/** De mejor a peor: más "sí", luego menos "no", luego la más cercana. */
export function ordenarFechas(e: Encuesta): ResultadoFecha[] {
  return e.opciones
    .map((fecha) => {
      const de = (valor: boolean | undefined) => e.participantes.filter((id) => e.respuestas[id]?.[fecha] === valor);
      return { fecha, si: de(true), no: de(false), faltan: de(undefined) };
    })
    .sort((a, b) => b.si.length - a.si.length || a.no.length - b.no.length || a.fecha.localeCompare(b.fecha));
}

export const todosPueden = (e: Encuesta, r: ResultadoFecha) => e.participantes.length > 0 && r.si.length === e.participantes.length;

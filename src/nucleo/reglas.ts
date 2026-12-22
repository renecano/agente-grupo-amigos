import { fechaBonita, leerFechas, normalizar } from "./fechas";
import { ejecutar, resumenCuentas, resumenEncuesta, type Contexto } from "./herramientas";
import { ErrorDeGrupo, nombreDe, type Estado } from "./tipos";

/**
 * Intérprete sin modelo. Entiende un puñado de frases y usa las mismas herramientas que
 * Claude. Mueve la demo pública y es el respaldo cuando no hay llave de Anthropic.
 */

export const AYUDA = `Esto es lo que entiendo:
• pagué 1200 de la carne (entre Ana y Beto)
• le pagué 300 a Beto · confirmo
• ¿quién debe qué?
• busca fecha para la cena: viernes, sábado
• puedo sábado, no puedo viernes
• fija el plan cena el sábado en casa de Beto
• acuerdo: el que cancela paga · acepto
• ¿qué acordamos? · planes · busca "hielo"`;

const MONTO = /\$?\s*(\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?)(?:\s*(?:pesos|mxn))?/i;
const limpiar = (t: string) => t.replace(/\s+/g, " ").replace(/^[\s:,.;-]+|[\s:,.;-]+$/g, "");

function personasEn(e: Estado, texto: string, yo: string): string[] {
  const palabras = normalizar(texto).split(/[^\p{L}\p{N}_]+/u);
  const ids: string[] = [];
  for (const [i, palabra] of palabras.entries()) {
    if (palabra === "yo" || palabra === "mi") { ids.push(yo); continue; }
    const candidatas = e.personas.filter((p) => {
      const partes = normalizar(p.nombre).split(/\s+/);
      return palabra.length > 1 && (partes[0] === palabra || normalizar(p.usuario ?? "") === palabra);
    });
    const exactas = candidatas.filter((p) => normalizar(p.nombre).split(/\s+/).every((parte, k) => palabras[i + k] === parte));
    const final = exactas.length === 1 ? exactas : candidatas;
    if (final.length > 1) throw new ErrorDeGrupo(`Hay más de una persona que se llama ${final[0]!.nombre.split(" ")[0]}. Escribe el nombre completo.`);
    if (final[0]) ids.push(final[0].id);
  }
  return [...new Set(ids)];
}

export function responderConReglas(e: Estado, textoOriginal: string, ctx: Contexto): string {
  try {
    // Los ids le sirven al modelo, no a la gente.
    return interpretar(e, limpiar(textoOriginal), ctx).replace(/ \((?:inv|pl|[gpfta])\d+\)/g, "");
  } catch (error) {
    if (error instanceof ErrorDeGrupo) return error.message;
    throw error;
  }
}

function interpretar(e: Estado, texto: string, ctx: Contexto): string {
  // NFC conserva la longitud al quitar acentos, así los índices sirven en ambos textos.
  const original = texto.normalize("NFC");
  const t = normalizar(original);
  const yo = ctx.solicitanteId;
  const usar = (nombre: string, entrada: object) => ejecutar(e, nombre, entrada, ctx);

  if (!t || /^\/?(ayuda|start|help)\b/.test(t)) return AYUDA;

  if (/^(no )?confirmo\b|^no me (ha )?(pago|pagado|llego)/.test(t)) {
    const recibido = /^confirmo/.test(t);
    const mios = e.pagos.filter((p) => p.estado === "pendiente" && p.aId === yo);
    const nombrados = personasEn(e, original, yo);
    const elegidos = nombrados.length ? mios.filter((p) => nombrados.includes(p.deId)) : mios;
    if (!elegidos.length) return "No tienes pagos por confirmar.";
    if (elegidos.length > 1) return `Tienes varios pagos por confirmar. Dime de quién: ${elegidos.map((p) => nombreDe(e, p.deId)).join(", ")}.`;
    return `${usar("responder_pago", { pago_id: elegidos[0]!.id, recibido })}\n${resumenCuentas(e)}`;
  }

  if (/\b(quien(es)? deben?|cuentas|cuanto debo|cuanto me deben|saldos?)\b/.test(t)) return usar("ver_cuentas", {});

  if (/^(yo )?(le )?(ya )?(le )?pague\b/.test(t)) {
    const m = original.match(MONTO);
    if (!m) return "¿Cuánto fue? Por ejemplo: pagué 1200 de la carne.";
    const monto = Number(m[1]!.replaceAll(",", ""));
    const resto = original.slice(m.index! + m[0].length);
    const destino = resto.match(/^\s*a\s+(.+)$/i);
    if (/^(yo )?(ya )?le\b/.test(t) || destino) {
      const [a] = personasEn(e, destino?.[1] ?? resto, yo);
      if (!a) return "¿A quién le pagaste? No reconozco ese nombre.";
      return usar("registrar_pago", { de_id: yo, a_id: a, monto });
    }
    const entre = normalizar(resto).search(/\bentre\b/);
    const concepto = limpiar((entre < 0 ? resto : resto.slice(0, entre)).replace(/^\s*(de|del|por|en|para)\s+/i, "").replace(/^(la|las|el|los)\s+/i, "")) || "gasto";
    const lista = entre < 0 ? "" : resto.slice(entre + 5);
    if (!lista || /^\s*tod[oa]s\b/i.test(lista)) return usar("registrar_gasto", { concepto, total: monto, pagador_id: yo });
    const ids = personasEn(e, lista, yo);
    // Si algún nombre no se reconoce, es mejor preguntar que dividir mal.
    const escritos = lista.split(/,|\s+y\s+/i).map(limpiar).filter(Boolean);
    if (ids.length !== escritos.length) return "No reconozco a todas las personas de esa lista. Escribe sus nombres como aparecen en el grupo.";
    return usar("registrar_gasto", { concepto, total: monto, pagador_id: yo, entre: ids });
  }

  const consulta = t.match(/^(busca|busquemos|encuentra|propon) (una )?fechas? para\s*/);
  if (consulta) {
    const resto = original.slice(consulta[0].length);
    const corte = resto.indexOf(":");
    const opciones = leerFechas(corte < 0 ? resto : resto.slice(corte + 1), ctx.hoy);
    if (corte < 0 || !opciones.length) return "Dame opciones, por ejemplo: busca fecha para la cena: viernes, sábado.";
    return usar("proponer_fechas", { titulo: limpiar(resto.slice(0, corte)), opciones });
  }

  if (/\b(puedo|no puedo)\b/.test(t) && !t.includes("?")) {
    const q = e.encuestas.at(-1);
    if (!q) return "No hay ninguna consulta de fechas abierta.";
    // Un día suelto se refiere a la opción de la consulta que cae ese día.
    const dias = (trozo: string) =>
      q.opciones.filter((o) => leerFechas(trozo, ctx.hoy).includes(o) || diasSueltos(trozo).includes(normalizar(fechaBonita(o)).split(" ")[0]!));
    const puede: string[] = [];
    const noPuede: string[] = [];
    let niega = false;
    for (const trozo of t.split(/(\bno puedo\b|\bpuedo\b)/)) {
      if (trozo === "no puedo") niega = true;
      else if (trozo === "puedo") niega = false;
      else if (/\b(todos|cualquiera|ninguno)\b/.test(trozo)) (niega ? noPuede : puede).push(...q.opciones);
      else (niega ? noPuede : puede).push(...dias(trozo));
    }
    if (!puede.length && !noPuede.length) return `Las opciones de "${q.titulo}" son: ${q.opciones.map(fechaBonita).join(", ")}.`;
    return usar("responder_fechas", { consulta_id: q.id, puede, no_puede: noPuede });
  }

  const plan = t.match(/^(fija|crea|arma|guarda) (el |un )?plan\s*:?\s*/);
  if (plan) {
    const resto = original.slice(plan[0].length);
    const n = normalizar(resto);
    const [fecha] = leerFechas(resto, ctx.hoy);
    const lugar = resto.match(/\sen\s+(.+)$/i)?.[1];
    const finTitulo = n.search(/\s(el|para el|en)\s|\s(manana|hoy)\b/);
    const titulo = limpiar(finTitulo < 0 ? resto : resto.slice(0, finTitulo));
    if (!titulo) return "¿Cómo se llama el plan?";
    return usar("guardar_plan", { titulo, ...(fecha ? { fecha } : {}), ...(lugar ? { lugar: limpiar(lugar) } : {}) });
  }

  if (/^acuerdo\b/.test(t)) {
    const contenido = limpiar(original.replace(/^acuerdo\s*:?/i, ""));
    return contenido ? usar("guardar_acuerdo", { texto: contenido }) : "¿Cuál es el acuerdo?";
  }

  if (/^(ya no|no) acepto\b|^acepto\b/.test(t)) {
    const a = e.acuerdos.at(-1);
    if (!a) return "No hay acuerdos guardados.";
    return usar("responder_acuerdo", { acuerdo_id: a.id, acepta: /^acepto/.test(t) });
  }

  if (/\b(acordamos|quedamos|acuerdos)\b/.test(t)) {
    if (!e.acuerdos.length) return "Todavía no han guardado acuerdos.";
    return e.acuerdos.map((a) => `• ${a.texto} (aceptan: ${a.aceptadoPor.map((x) => nombreDe(e, x)).join(", ")})`).join("\n");
  }

  if (/\bplan(es)?\b/.test(t)) {
    const activos = e.planes.filter((p) => !p.cancelado);
    if (!activos.length) return "No hay planes guardados.";
    return activos.map((p) => `• ${p.titulo}: ${p.fecha ? fechaBonita(p.fecha) : "sin fecha"}${p.lugar ? `, en ${p.lugar}` : ""}`).join("\n");
  }

  if (/\bfechas?\b|\bcuando\b/.test(t) && e.encuestas.length) return resumenEncuesta(e, e.encuestas.at(-1)!);

  const busqueda = t.match(/^(busca|que dijimos (de|sobre)|quien dijo)\s+/);
  if (busqueda) return usar("buscar_mensajes", { palabras: original.slice(busqueda[0].length) });

  return `No entendí eso.\n${AYUDA}`;
}

const diasSueltos = (t: string): string[] => normalizar(t).match(/\b(lunes|martes|miercoles|jueves|viernes|sabado|domingo)\b(?!\s+\d)/g) ?? [];

import { z } from "zod";
import { aCentavos, liquidar, pesos, repartir, saldos } from "./cuentas";
import { fechaBonita, normalizar, ordenarFechas, todosPueden, validarFecha } from "./fechas";
import { ErrorDeGrupo, nombreDe, nuevoId, persona, type Encuesta, type Estado, type Mensaje, type Plan } from "./tipos";

/**
 * Lo único que puede cambiar la memoria del grupo. El modelo pide; este archivo decide.
 *
 * El agente es de varias personas, así que cada cambio lleva un responsable. Ese
 * responsable nunca lo elige el modelo: es quien escribió el mensaje que se atiende o,
 * si el modelo cita otro mensaje con `mensaje_id`, quien escribió ese mensaje.
 */
export interface Contexto {
  solicitanteId: string;
  hoy: string;
  mensajes: Mensaje[];
}

const id = z.string().min(1).max(64);
const texto = z.string().trim().min(1).max(300);
const cita = {
  mensaje_id: id.optional().describe(
    "Id del mensaje del chat donde la persona dijo esto. Omítelo si lo pide quien te está hablando ahora. El cambio queda a nombre de quien escribió ese mensaje.",
  ),
};

interface Herramienta<S extends z.ZodObject> {
  descripcion: string;
  esquema: S;
  correr: (e: Estado, input: z.infer<S>, actorId: string, ctx: Contexto) => string;
}
const definir = <S extends z.ZodObject>(h: Herramienta<S>) => h as unknown as Herramienta<z.ZodObject>;

const buscar = <T extends { id: string }>(lista: T[], idBuscado: string, que: string): T => {
  const x = lista.find((y) => y.id === idBuscado);
  if (!x) throw new ErrorDeGrupo(`No encuentro ${que} "${idBuscado}".`);
  return x;
};

const planActivo = (e: Estado, planId: string): Plan => {
  const p = buscar(e.planes, planId, "el plan");
  if (p.cancelado) throw new ErrorDeGrupo(`El plan "${p.titulo}" está cancelado.`);
  return p;
};

export function resumenCuentas(e: Estado): string {
  const movimientos = liquidar(saldos(e));
  const lineas = movimientos.map((t) => `${nombreDe(e, t.deId)} le debe ${pesos(t.monto)} a ${nombreDe(e, t.aId)}`);
  const pendientes = e.pagos
    .filter((p) => p.estado === "pendiente")
    .map((p) => `Falta que ${nombreDe(e, p.aId)} confirme ${pesos(p.monto)} de ${nombreDe(e, p.deId)} (${p.id})`);
  return [...(lineas.length ? lineas : ["Están a mano: nadie debe nada."]), ...pendientes].join("\n");
}

export function resumenEncuesta(e: Estado, q: Encuesta): string {
  const nombres = (ids: string[]) => ids.map((x) => nombreDe(e, x)).join(", ");
  const orden = ordenarFechas(q);
  const lineas = orden.map((r) => {
    const partes = [`${r.si.length} de ${q.participantes.length} pueden`];
    if (r.no.length) partes.push(`no puede: ${nombres(r.no)}`);
    if (r.faltan.length) partes.push(`falta: ${nombres(r.faltan)}`);
    return `${fechaBonita(r.fecha)}: ${partes.join("; ")}`;
  });
  const completas = orden.filter((r) => todosPueden(q, r)).map((r) => fechaBonita(r.fecha));
  const remate = completas.length ? `Todos pueden: ${completas.join(" y ")}.` : "Todavía no hay una fecha en la que todos hayan dicho que sí.";
  return [`${q.titulo} (${q.id})`, ...lineas, remate].join("\n");
}

export const HERRAMIENTAS: Record<string, Herramienta<z.ZodObject>> = {
  agregar_invitado: definir({
    descripcion: "Da de alta a alguien que participa pero aún no ha escrito en el chat. Revisa antes que no esté ya en la lista de personas.",
    esquema: z.object({ nombre: z.string().trim().min(1).max(40), ...cita }),
    correr(e, { nombre }) {
      if (e.personas.some((p) => normalizar(p.nombre) === normalizar(nombre))) throw new ErrorDeGrupo(`Ya hay alguien que se llama ${nombre}. Usa un nombre que se distinga.`);
      const nuevo = { id: nuevoId(e, "inv"), nombre, invitado: true };
      e.personas.push(nuevo);
      return `Agregué a ${nombre} como invitado (${nuevo.id}).`;
    },
  }),
  reclamar_invitado: definir({
    descripcion: "Une a un invitado con la persona real cuando ella misma dice que es ese invitado.",
    esquema: z.object({ invitado_id: id, ...cita }),
    correr(e, { invitado_id }, actorId) {
      const inv = persona(e, invitado_id);
      if (!inv.invitado) throw new ErrorDeGrupo(`${inv.nombre} no es un invitado.`);
      unirPersonas(e, invitado_id, actorId);
      return `Listo: lo de ${inv.nombre} (invitado) ahora es de ${nombreDe(e, actorId)}.`;
    },
  }),
  registrar_gasto: definir({
    descripcion: "Anota un gasto compartido. Sin `entre` ni `partes`, se divide en partes iguales entre todas las personas conocidas. Usa `partes` solo si el grupo dio montos distintos por persona.",
    esquema: z.object({
      concepto: texto,
      total: z.number().describe("En pesos, por ejemplo 1200.50"),
      pagador_id: id.describe("Quien puso el dinero"),
      entre: z.array(id).min(1).max(50).optional().describe("Ids de quienes participan; incluye a quien pagó si también le toca"),
      partes: z.array(z.object({ persona_id: id, monto: z.number() })).min(1).max(50).optional(),
      ...cita,
    }),
    correr(e, input, actorId, ctx) {
      const total = aCentavos(input.total);
      persona(e, input.pagador_id);
      let partes: Record<string, number>;
      if (input.partes) {
        partes = {};
        for (const p of input.partes) partes[p.persona_id] = (partes[p.persona_id] ?? 0) + aCentavos(p.monto);
        const suma = Object.values(partes).reduce((a, b) => a + b, 0);
        if (suma !== total) throw new ErrorDeGrupo(`Las partes suman ${pesos(suma)}, pero el total es ${pesos(total)}.`);
      } else partes = repartir(total, input.entre ?? e.personas.map((p) => p.id));
      Object.keys(partes).forEach((x) => persona(e, x));
      const g = { id: nuevoId(e, "g"), concepto: input.concepto, total, pagadorId: input.pagador_id, partes, registradoPor: actorId, fecha: ctx.hoy };
      e.gastos.push(g);
      const montos = Object.values(partes);
      const parejo = Math.max(...montos) - Math.min(...montos) <= 1;
      return `Anoté ${pesos(total)} de ${g.concepto} (${g.id}). Pagó ${nombreDe(e, g.pagadorId)}, entre ${Object.keys(partes).map((x) => nombreDe(e, x)).join(", ")}${parejo ? `: ${pesos(Math.min(...montos))} por persona` : ""}.`;
    },
  }),
  anular_gasto: definir({
    descripcion: "Anula un gasto equivocado. Solo puede quien lo registró o quien lo pagó.",
    esquema: z.object({ gasto_id: id, ...cita }),
    correr(e, { gasto_id }, actorId) {
      const g = buscar(e.gastos, gasto_id, "el gasto");
      if (g.anuladoPor) throw new ErrorDeGrupo("Ese gasto ya estaba anulado.");
      if (actorId !== g.registradoPor && actorId !== g.pagadorId)
        throw new ErrorDeGrupo(`Ese gasto solo lo puede anular ${[...new Set([g.registradoPor, g.pagadorId])].map((x) => nombreDe(e, x)).join(" o ")}.`);
      g.anuladoPor = actorId;
      return `Anulé ${g.concepto} por ${pesos(g.total)}.`;
    },
  }),
  registrar_pago: definir({
    descripcion: "Anota que alguien le pagó a otra persona lo que le debía. Si lo dice quien pagó, queda pendiente hasta que confirme quien recibe.",
    esquema: z.object({ de_id: id, a_id: id, monto: z.number().describe("En pesos"), ...cita }),
    correr(e, { de_id, a_id, monto }, actorId, ctx) {
      const de = persona(e, de_id);
      const a = persona(e, a_id);
      if (de_id === a_id) throw new ErrorDeGrupo("Nadie se paga a sí mismo.");
      if (actorId !== de_id && actorId !== a_id) throw new ErrorDeGrupo(`Ese pago lo tiene que decir ${de.nombre} o ${a.nombre}.`);
      const confirmado = actorId === a_id || Boolean(a.invitado);
      const p = { id: nuevoId(e, "p"), deId: de_id, aId: a_id, monto: aCentavos(monto), estado: confirmado ? "confirmado" as const : "pendiente" as const, fecha: ctx.hoy };
      e.pagos.push(p);
      return confirmado
        ? `Anoté que ${de.nombre} le pagó ${pesos(p.monto)} a ${a.nombre} (${p.id}).`
        : `${de.nombre} dice que le pagó ${pesos(p.monto)} a ${a.nombre} (${p.id}). ${a.nombre}, ¿confirmas? Lo descuento cuando digas que sí.`;
    },
  }),
  responder_pago: definir({
    descripcion: "Quien recibe confirma o rechaza un pago pendiente.",
    esquema: z.object({ pago_id: id, recibido: z.boolean(), ...cita }),
    correr(e, { pago_id, recibido }, actorId) {
      const p = buscar(e.pagos, pago_id, "el pago");
      if (p.estado !== "pendiente") throw new ErrorDeGrupo(`Ese pago ya está ${p.estado}.`);
      if (actorId !== p.aId) throw new ErrorDeGrupo(`Solo ${nombreDe(e, p.aId)} puede confirmar ese pago.`);
      p.estado = recibido ? "confirmado" : "rechazado";
      return `${nombreDe(e, p.aId)} ${recibido ? "confirmó" : "rechazó"} ${pesos(p.monto)} de ${nombreDe(e, p.deId)}.`;
    },
  }),
  ver_cuentas: definir({
    descripcion: "Quién le debe cuánto a quién, con el menor número de transferencias, y pagos por confirmar. Úsala siempre para hablar de deudas; no las calcules tú.",
    esquema: z.object({}),
    correr: (e) => resumenCuentas(e),
  }),
  proponer_fechas: definir({
    descripcion: "Abre una consulta para encontrar la fecha en que todos pueden.",
    esquema: z.object({
      titulo: texto,
      opciones: z.array(z.string()).min(1).max(14).describe("Fechas AAAA-MM-DD"),
      participantes: z.array(id).min(1).max(50).optional().describe("Por omisión, todas las personas del grupo que ya escribieron"),
      ...cita,
    }),
    correr(e, input, _actor, ctx) {
      const opciones = [...new Set(input.opciones.map(validarFecha))].sort();
      if (opciones[0]! < ctx.hoy) throw new ErrorDeGrupo(`${fechaBonita(opciones[0]!)} ya pasó.`);
      const participantes = [...new Set(input.participantes ?? e.personas.filter((p) => !p.invitado).map((p) => p.id))];
      participantes.forEach((x) => persona(e, x));
      const q = { id: nuevoId(e, "f"), titulo: input.titulo, opciones, participantes, respuestas: {} };
      e.encuestas.push(q);
      return `Abrí la consulta "${q.titulo}" (${q.id}): ${opciones.map(fechaBonita).join(", ")}. Díganme cuáles pueden.`;
    },
  }),
  responder_fechas: definir({
    descripcion: "Guarda qué días puede o no puede una persona. Cada quien responde solo por sí mismo: para anotar a otra persona, cita con mensaje_id el mensaje donde ella lo dijo.",
    esquema: z.object({ consulta_id: id, puede: z.array(z.string()).max(14), no_puede: z.array(z.string()).max(14), ...cita }),
    correr(e, input, actorId) {
      const q = buscar(e.encuestas, input.consulta_id, "la consulta");
      const dias = [...input.puede, ...input.no_puede].map(validarFecha);
      if (dias.length === 0) throw new ErrorDeGrupo("Falta decir qué días.");
      const ajena = dias.find((d) => !q.opciones.includes(d));
      if (ajena) throw new ErrorDeGrupo(`${fechaBonita(ajena)} no está entre las opciones de "${q.titulo}".`);
      if (input.puede.some((d) => input.no_puede.includes(d))) throw new ErrorDeGrupo("Hay un día marcado como sí y como no.");
      const r = (q.respuestas[actorId] ??= {});
      input.puede.forEach((d) => { r[d] = true; });
      input.no_puede.forEach((d) => { r[d] = false; });
      if (!q.participantes.includes(actorId)) q.participantes.push(actorId);
      return `Anotado, ${nombreDe(e, actorId)}.\n${resumenEncuesta(e, q)}`;
    },
  }),
  ver_fechas: definir({
    descripcion: "Resultado de una consulta de fechas: quién puede, quién no y quién falta.",
    esquema: z.object({ consulta_id: id }),
    correr: (e, { consulta_id }) => resumenEncuesta(e, buscar(e.encuestas, consulta_id, "la consulta")),
  }),
  guardar_plan: definir({
    descripcion: "Crea un plan, o cambia su título, fecha o lugar si das plan_id.",
    esquema: z.object({ plan_id: id.optional(), titulo: texto.optional(), fecha: z.string().optional().describe("AAAA-MM-DD"), lugar: texto.optional(), ...cita }),
    correr(e, input, _actor, ctx) {
      const fecha = input.fecha === undefined ? undefined : validarFecha(input.fecha);
      if (fecha && fecha < ctx.hoy) throw new ErrorDeGrupo(`${fechaBonita(fecha)} ya pasó.`);
      let p: Plan;
      if (input.plan_id) p = planActivo(e, input.plan_id);
      else {
        if (!input.titulo) throw new ErrorDeGrupo("El plan necesita un título.");
        p = { id: nuevoId(e, "pl"), titulo: input.titulo, tareas: [] };
        e.planes.push(p);
      }
      if (input.titulo) p.titulo = input.titulo;
      if (input.lugar) p.lugar = input.lugar;
      if (fecha && fecha !== p.fecha) { p.fecha = fecha; p.recordado = false; }
      return `Plan ${input.plan_id ? "actualizado" : "guardado"} (${p.id}): ${p.titulo}${p.fecha ? `, ${fechaBonita(p.fecha)}` : ", sin fecha"}${p.lugar ? `, en ${p.lugar}` : ""}.`;
    },
  }),
  cancelar_plan: definir({
    descripcion: "Cancela un plan cuando alguien lo pide de forma explícita.",
    esquema: z.object({ plan_id: id, ...cita }),
    correr(e, { plan_id }, actorId) {
      const p = planActivo(e, plan_id);
      p.cancelado = true;
      return `${nombreDe(e, actorId)} canceló el plan "${p.titulo}".`;
    },
  }),
  agregar_tarea: definir({
    descripcion: "Agrega a un plan algo que hay que hacer o llevar. Solo asigna responsable si es quien habla o si se ofreció en el mensaje citado; si no, déjala sin asignar.",
    esquema: z.object({ plan_id: id, texto, la_toma: z.boolean().describe("true si la persona responsable del mensaje se encarga"), ...cita }),
    correr(e, input, actorId) {
      const p = planActivo(e, input.plan_id);
      const t = { id: nuevoId(e, "t"), texto: input.texto, hecha: false, ...(input.la_toma ? { responsableId: actorId } : {}) };
      p.tareas.push(t);
      return `En "${p.titulo}": ${t.texto} (${t.id}), ${input.la_toma ? `a cargo de ${nombreDe(e, actorId)}` : "sin responsable todavía"}.`;
    },
  }),
  actualizar_tarea: definir({
    descripcion: "La persona toma una tarea, la suelta o la marca como hecha.",
    esquema: z.object({ plan_id: id, tarea_id: id, accion: z.enum(["tomar", "soltar", "hecha"]), ...cita }),
    correr(e, input, actorId) {
      const t = buscar(planActivo(e, input.plan_id).tareas, input.tarea_id, "la tarea");
      if (t.responsableId && t.responsableId !== actorId) throw new ErrorDeGrupo(`Esa tarea es de ${nombreDe(e, t.responsableId)}.`);
      if (input.accion === "soltar") delete t.responsableId;
      else t.responsableId = actorId;
      if (input.accion === "hecha") t.hecha = true;
      return `${t.texto}: ${input.accion === "soltar" ? "sin responsable" : `${nombreDe(e, actorId)}${t.hecha ? ", hecha" : ""}`}.`;
    },
  }),
  guardar_acuerdo: definir({
    descripcion: "Guarda algo que el grupo quiere recordar como acuerdo. Empieza aceptado solo por quien lo dijo; los demás lo aceptan por su cuenta.",
    esquema: z.object({ texto, ...cita }),
    correr(e, input, actorId, ctx) {
      const a = { id: nuevoId(e, "a"), texto: input.texto, propuestoPor: actorId, aceptadoPor: [actorId], fecha: ctx.hoy };
      e.acuerdos.push(a);
      return `Guardé el acuerdo (${a.id}): "${a.texto}". Por ahora lo acepta ${nombreDe(e, actorId)}; los demás pueden decir "acepto".`;
    },
  }),
  responder_acuerdo: definir({
    descripcion: "La persona acepta un acuerdo o retira su aceptación. Si ya nadie lo acepta, el acuerdo se borra.",
    esquema: z.object({ acuerdo_id: id, acepta: z.boolean(), ...cita }),
    correr(e, input, actorId) {
      const a = buscar(e.acuerdos, input.acuerdo_id, "el acuerdo");
      a.aceptadoPor = a.aceptadoPor.filter((x) => x !== actorId);
      if (input.acepta) a.aceptadoPor.push(actorId);
      if (a.aceptadoPor.length === 0) {
        e.acuerdos = e.acuerdos.filter((x) => x !== a);
        return `Ya nadie acepta "${a.texto}", así que lo quité.`;
      }
      return `"${a.texto}": lo aceptan ${a.aceptadoPor.map((x) => nombreDe(e, x)).join(", ")}.`;
    },
  }),
  buscar_mensajes: definir({
    descripcion: "Busca en lo que se ha hablado en el grupo, por palabras. Úsala cuando pregunten por algo que no está en los mensajes recientes ni en la memoria.",
    esquema: z.object({ palabras: z.string().trim().min(2).max(100) }),
    correr(_e, { palabras }, _actor, ctx) {
      const claves = normalizar(palabras).split(/[^\p{L}\p{N}]+/u).filter((x) => x.length > 2);
      if (!claves.length) throw new ErrorDeGrupo("Dame una palabra más larga para buscar.");
      const hallados = ctx.mensajes
        .map((m) => ({ m, puntos: claves.filter((c) => normalizar(m.texto).includes(c)).length }))
        .filter((x) => x.puntos > 0)
        .sort((a, b) => b.puntos - a.puntos || b.m.fecha.localeCompare(a.m.fecha))
        .slice(0, 10);
      if (!hallados.length) return "No encontré mensajes con eso.";
      return hallados.map(({ m }) => `[${m.id}] ${m.fecha.slice(0, 10)} ${m.autor}: ${m.texto}`).join("\n");
    },
  }),
};

/** Valida, decide a nombre de quién va el cambio y lo aplica sobre `estado`. */
export function ejecutar(estado: Estado, nombre: string, entrada: unknown, ctx: Contexto): string {
  const h = Object.hasOwn(HERRAMIENTAS, nombre) ? HERRAMIENTAS[nombre] : undefined;
  if (!h) throw new ErrorDeGrupo(`No existe la herramienta "${nombre}".`);
  const r = h.esquema.strict().safeParse(entrada);
  if (!r.success) throw new ErrorDeGrupo(`Datos inválidos: ${r.error.issues.map((i) => `${i.path.join(".") || "entrada"}: ${i.message}`).join("; ")}`);
  let actorId = ctx.solicitanteId;
  const citado = r.data["mensaje_id"];
  if (typeof citado === "string") {
    const m = ctx.mensajes.find((x) => x.id === citado);
    if (!m) throw new ErrorDeGrupo(`No encuentro el mensaje "${citado}".`);
    actorId = m.autorId;
  }
  persona(estado, actorId);
  return h.correr(estado, r.data, actorId, ctx);
}

function unirPersonas(e: Estado, viejo: string, nuevo: string) {
  const cambia = (x: string) => (x === viejo ? nuevo : x);
  const unicos = (xs: string[]) => [...new Set(xs.map(cambia))];
  for (const g of e.gastos) {
    g.pagadorId = cambia(g.pagadorId);
    if (viejo in g.partes) {
      g.partes[nuevo] = (g.partes[nuevo] ?? 0) + g.partes[viejo]!;
      delete g.partes[viejo];
    }
  }
  for (const p of e.pagos) { p.deId = cambia(p.deId); p.aId = cambia(p.aId); }
  for (const q of e.encuestas) q.participantes = unicos(q.participantes);
  e.personas = e.personas.filter((p) => p.id !== viejo);
}

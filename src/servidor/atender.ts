import { hoyEn } from "@/nucleo/fechas";
import { AYUDA, responderConReglas } from "@/nucleo/reglas";
import { registrarPersona, type Mensaje, type Persona } from "@/nucleo/tipos";
import type { Almacen } from "./almacen";
import { responderConClaude, type ClienteClaude } from "./agente";
import { paraElBot, type Telegram, type Update, type UsuarioTelegram } from "./telegram";

export interface Dependencias {
  almacen: Almacen;
  telegram: Telegram;
  usuarioBot: string;
  zona: string;
  cliente?: ClienteClaude;
  modelo: string;
  maxTurnosGrupo: number;
  maxTurnosTotal: number;
  chatsPermitidos?: string[];
  ahora?: () => Date;
}

const BIENVENIDA = `Hola, soy Compa. Desde ahora leo este chat y guardo una memoria que es de todo el grupo: cuentas, fechas, planes y acuerdos.

Cualquiera puede ver lo que recuerdo, y un administrador puede borrarlo todo con /borrar_memoria. Para hablarme, menciónenme o respondan a un mensaje mío. /ayuda muestra ejemplos.`;

const aPersona = (u: UsuarioTelegram): Persona => ({
  id: `u${u.id}`,
  nombre: [u.first_name, u.last_name].filter(Boolean).join(" ").slice(0, 60),
  ...(u.username ? { usuario: u.username } : {}),
});

export async function atender(update: Update, d: Dependencias): Promise<void> {
  const m = update.message;
  if (!m) return;
  const grupo = String(m.chat.id);
  if (d.chatsPermitidos && !d.chatsPermitidos.includes(grupo)) return;
  if (!(await d.almacen.primeraVez(`${update.update_id}`))) return;

  if (m.migrate_to_chat_id) return d.almacen.mudar(grupo, String(m.migrate_to_chat_id));

  if (m.new_chat_members?.length) {
    const personas = m.new_chat_members.filter((u) => !u.is_bot).map(aPersona);
    if (personas.length) await d.almacen.actualizar(grupo, (e) => personas.forEach((p) => registrarPersona(e, p)));
    if (m.new_chat_members.some((u) => u.username?.toLowerCase() === d.usuarioBot.toLowerCase())) await d.telegram.enviar(m.chat.id, BIENVENIDA);
    return;
  }

  // Un administrador anónimo o un canal no son una persona a quien atribuirle algo.
  if (!m.from || m.from.is_bot || m.sender_chat) return;
  const { dirigido, texto } = paraElBot(m, d.usuarioBot);
  if (!texto && !dirigido) return;

  const autor = aPersona(m.from);
  await d.almacen.actualizar(grupo, (e) => {
    registrarPersona(e, autor);
    if (m.chat.title) e.titulo = m.chat.title;
  });

  const comando = /^\/(\w+)/.exec(texto)?.[1]?.toLowerCase();
  if (comando === "borrar_memoria") {
    const puede = m.chat.type === "private" || (await d.telegram.esAdmin(m.chat.id, m.from.id));
    if (!puede) return d.telegram.enviar(m.chat.id, "La memoria es de todos, así que solo un administrador del grupo puede borrarla.", m.message_id);
    if (!/\bconfirmo\b/i.test(texto)) return d.telegram.enviar(m.chat.id, "Esto borra cuentas, fechas, planes, acuerdos y mensajes, y no se puede deshacer. Para seguir, escribe: /borrar_memoria confirmo", m.message_id);
    await d.almacen.borrar(grupo);
    return d.telegram.enviar(m.chat.id, "Listo, borré toda la memoria de este grupo.", m.message_id);
  }

  const actual: Mensaje = { id: `m${m.message_id}`, autorId: autor.id, autor: autor.nombre, texto: texto.slice(0, 2000), fecha: new Date(m.date * 1000).toISOString() };
  await d.almacen.agregarMensaje(grupo, actual);
  if (!dirigido) return;
  if (comando === "start" || comando === "ayuda" || !texto) return d.telegram.enviar(m.chat.id, AYUDA, m.message_id);

  try {
    const respuesta = await responder(actual, grupo, m.chat.id, d);
    // Compa también recuerda lo que dijo: si preguntó algo, entiende la contestación.
    await d.almacen.agregarMensaje(grupo, { id: `r${m.message_id}`, autorId: "compa", autor: "Compa", texto: respuesta, fecha: (d.ahora?.() ?? new Date()).toISOString() });
    await d.telegram.enviar(m.chat.id, respuesta, m.message_id);
  } catch (error) {
    console.error("no se pudo atender el mensaje", error);
    await d.telegram.enviar(m.chat.id, "Algo falló de mi lado. Revisen /cuentas antes de repetir el mensaje, por si alcancé a anotarlo.", m.message_id);
  }
}

async function responder(actual: Mensaje, grupo: string, chatId: number, d: Dependencias): Promise<string> {
  const hoy = hoyEn(d.zona, d.ahora?.());
  const conReglas = async () => {
    const mensajes = await d.almacen.mensajes(grupo);
    return d.almacen.actualizar(grupo, (e) => responderConReglas(e, actual.texto.replace(/^\//, ""), { solicitanteId: actual.autorId, hoy, mensajes }));
  };
  // Las consultas directas no necesitan modelo.
  if (!d.cliente || /^\/(cuentas|planes|acuerdos)\b/.test(actual.texto)) return conReglas();

  const delGrupo = await d.almacen.contar(`turnos:${hoy}:${grupo}`);
  if (delGrupo > d.maxTurnosGrupo || (await d.almacen.contar(`turnos:${hoy}`)) > d.maxTurnosTotal)
    return `Ya llegué al límite de respuestas de hoy, así que contesto en modo sencillo.\n\n${await conReglas()}`;

  await d.telegram.escribiendo(chatId).catch(() => {});
  return responderConClaude({ cliente: d.cliente, modelo: d.modelo, almacen: d.almacen, grupo, actual, hoy });
}

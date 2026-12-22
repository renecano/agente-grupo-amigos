import { z } from "zod";

const usuario = z.object({ id: z.number(), is_bot: z.boolean(), first_name: z.string(), last_name: z.string().optional(), username: z.string().optional() });
const chat = z.object({ id: z.number(), type: z.string(), title: z.string().optional() });
const mensaje = z.object({
  message_id: z.number(),
  date: z.number(),
  from: usuario.optional(),
  sender_chat: chat.optional(),
  chat,
  text: z.string().optional(),
  caption: z.string().optional(),
  entities: z.array(z.object({ type: z.string(), offset: z.number(), length: z.number(), user: usuario.optional() })).optional(),
  reply_to_message: z.object({ from: usuario.optional() }).optional(),
  new_chat_members: z.array(usuario).optional(),
  migrate_to_chat_id: z.number().optional(),
});
export const esquemaUpdate = z.object({ update_id: z.number(), message: mensaje.optional() });
export type Update = z.infer<typeof esquemaUpdate>;
export type MensajeTelegram = z.infer<typeof mensaje>;
export type UsuarioTelegram = z.infer<typeof usuario>;

export interface Telegram {
  enviar(chatId: number | string, texto: string, respondeA?: number): Promise<void>;
  escribiendo(chatId: number): Promise<void>;
  esAdmin(chatId: number, usuarioId: number): Promise<boolean>;
}

const COMANDOS = [
  { command: "cuentas", description: "Quién le debe a quién" },
  { command: "planes", description: "Planes guardados" },
  { command: "acuerdos", description: "Lo que se acordó" },
  { command: "ayuda", description: "Ejemplos de lo que entiendo" },
  { command: "borrar_memoria", description: "Borrar todo (administradores)" },
];

export interface Identidad { usuario: string; leeTodo: boolean }
export interface Configurador {
  yo(): Promise<Identidad>;
  conectar(url: string, secreto: string): Promise<void>;
}

export class ErrorTelegram extends Error {
  constructor(metodo: string, public codigo: number, descripcion: string) {
    super(`Telegram ${metodo}: ${codigo} ${descripcion}`);
  }
}

export function clienteTelegram(token: string, pedir: typeof fetch = fetch): Telegram & Configurador {
  async function llamar(metodo: string, cuerpo: object): Promise<unknown> {
    const r = await pedir(`https://api.telegram.org/bot${token}/${metodo}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(cuerpo),
      signal: AbortSignal.timeout(10_000),
    });
    const datos = (await r.json()) as { ok: boolean; result?: unknown; error_code?: number; description?: string };
    if (!datos.ok) throw new ErrorTelegram(metodo, datos.error_code ?? r.status, datos.description ?? "");
    return datos.result;
  }
  return {
    async yo() {
      const u = (await llamar("getMe", {})) as { username: string; can_read_all_group_messages?: boolean };
      return { usuario: u.username, leeTodo: u.can_read_all_group_messages === true };
    },
    async conectar(url, secret_token) {
      await llamar("setWebhook", { url, secret_token, allowed_updates: ["message"] });
      await llamar("setMyCommands", { commands: COMANDOS });
    },
    async enviar(chat_id, texto, respondeA) {
      // Sin parse_mode: lo que escribe la gente o el modelo nunca se interpreta como formato.
      for (let i = 0; i === 0 || i < texto.length; i += 4000) {
        await llamar("sendMessage", {
          chat_id,
          text: texto.slice(i, i + 4000),
          link_preview_options: { is_disabled: true },
          ...(respondeA && i === 0 ? { reply_parameters: { message_id: respondeA, allow_sending_without_reply: true } } : {}),
        });
      }
    },
    async escribiendo(chat_id) { await llamar("sendChatAction", { chat_id, action: "typing" }); },
    async esAdmin(chat_id, user_id) {
      const m = (await llamar("getChatMember", { chat_id, user_id })) as { status: string };
      return m.status === "creator" || m.status === "administrator";
    },
  };
}

/** Texto sin la mención al bot, y si el mensaje iba dirigido a él. */
export function paraElBot(m: MensajeTelegram, usuarioBot: string): { dirigido: boolean; texto: string } {
  const original = m.text ?? m.caption ?? "";
  const mencion = new RegExp(`@${usuarioBot.replace(/[^\w]/g, "")}(?!\\w)`, "gi");
  const comandoAjeno = /^\/\w+@(\w+)/.exec(original);
  if (comandoAjeno && comandoAjeno[1]!.toLowerCase() !== usuarioBot.toLowerCase()) return { dirigido: false, texto: original };
  const dirigido =
    m.chat.type === "private" ||
    mencion.test(original) ||
    /^\/\w+/.test(original) ||
    m.reply_to_message?.from?.username?.toLowerCase() === usuarioBot.toLowerCase();
  return { dirigido, texto: original.replace(mencion, " ").replace(/\s+/g, " ").trim() };
}

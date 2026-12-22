import { Redis } from "@upstash/redis";
import { estadoVacio, type Estado, type Mensaje } from "@/nucleo/tipos";
import { config } from "./config";

export const MAX_MENSAJES = 2000;
const DOS_DIAS = 60 * 60 * 48;

export interface Almacen {
  leer(grupo: string): Promise<Estado>;
  /**
   * Aplica `cambio` sobre la versión más reciente y la guarda de forma atómica.
   * Si otra petición se adelantó, repite con el estado nuevo, así que `cambio` no
   * debe tener efectos fuera del estado. Si lanza un error, no se guarda nada.
   */
  actualizar<T>(grupo: string, cambio: (estado: Estado) => T): Promise<T>;
  agregarMensaje(grupo: string, m: Mensaje): Promise<void>;
  mensajes(grupo: string): Promise<Mensaje[]>;
  /** true la primera vez que se ve la clave. Telegram reintenta sus envíos. */
  primeraVez(clave: string): Promise<boolean>;
  /** Suma uno al contador (que vence solo) y devuelve el total. */
  contar(clave: string): Promise<number>;
  grupos(): Promise<string[]>;
  borrar(grupo: string): Promise<void>;
  /** Telegram cambia el id cuando un grupo pasa a supergrupo. */
  mudar(viejo: string, nuevo: string): Promise<void>;
}

export class AlmacenMemoria implements Almacen {
  private estados = new Map<string, Estado>();
  private chats = new Map<string, Mensaje[]>();
  private claves = new Map<string, number>();

  async leer(g: string) { return structuredClone(this.estados.get(g) ?? estadoVacio(g)); }
  async actualizar<T>(g: string, cambio: (e: Estado) => T) {
    const e = structuredClone(this.estados.get(g) ?? estadoVacio(g));
    const r = cambio(e);
    this.estados.set(g, e);
    return r;
  }
  async agregarMensaje(g: string, m: Mensaje) {
    this.chats.set(g, [...(this.chats.get(g) ?? []), m].slice(-MAX_MENSAJES));
  }
  async mensajes(g: string) { return [...(this.chats.get(g) ?? [])]; }
  async contar(c: string) {
    const n = (this.claves.get(c) ?? 0) + 1;
    this.claves.set(c, n);
    return n;
  }
  async primeraVez(c: string) { return (await this.contar(`visto:${c}`)) === 1; }
  async grupos() { return [...this.estados.keys()]; }
  async borrar(g: string) { this.estados.delete(g); this.chats.delete(g); }
  async mudar(viejo: string, nuevo: string) {
    const e = this.estados.get(viejo);
    if (e && !this.estados.has(nuevo)) this.estados.set(nuevo, { ...e, id: nuevo });
    const m = this.chats.get(viejo);
    if (m) this.chats.set(nuevo, [...m, ...(this.chats.get(nuevo) ?? [])]);
    await this.borrar(viejo);
  }
}

const GUARDAR_SI_VERSION = `
if (redis.call('GET', KEYS[2]) or '0') ~= ARGV[1] then return 0 end
redis.call('SET', KEYS[1], ARGV[2])
redis.call('INCR', KEYS[2])
redis.call('SADD', KEYS[3], ARGV[3])
return 1`;

export class AlmacenRedis implements Almacen {
  constructor(private r: Redis) {}

  private estado = (g: string) => `compa:g:${g}:estado`;
  private version = (g: string) => `compa:g:${g}:version`;
  private chat = (g: string) => `compa:g:${g}:chat`;
  private lista = "compa:grupos";

  private async leerConVersion(g: string): Promise<[Estado, string]> {
    const [crudo, version] = await this.r.mget<[string | null, string | null]>(this.estado(g), this.version(g));
    return [crudo ? (JSON.parse(crudo) as Estado) : estadoVacio(g), String(version ?? "0")];
  }
  async leer(g: string) { return (await this.leerConVersion(g))[0]; }

  async actualizar<T>(g: string, cambio: (e: Estado) => T): Promise<T> {
    for (let intento = 0; intento < 12; intento++) {
      const [e, version] = await this.leerConVersion(g);
      const antes = JSON.stringify(e);
      const r = cambio(e);
      const despues = JSON.stringify(e);
      if (antes === despues) return r;
      const ok = await this.r.eval(GUARDAR_SI_VERSION, [this.estado(g), this.version(g), this.lista], [version, despues, g]);
      if (Number(ok) === 1) return r;
      await new Promise((listo) => setTimeout(listo, Math.random() * 40 * (intento + 1)));
    }
    throw new Error("La memoria del grupo está muy ocupada");
  }

  async agregarMensaje(g: string, m: Mensaje) {
    await this.r.pipeline().rpush(this.chat(g), JSON.stringify(m)).ltrim(this.chat(g), -MAX_MENSAJES, -1).exec();
  }
  async mensajes(g: string) {
    return (await this.r.lrange<string>(this.chat(g), 0, -1)).map((x) => JSON.parse(x) as Mensaje);
  }
  async primeraVez(c: string) {
    return (await this.r.set(`compa:visto:${c}`, "1", { nx: true, ex: DOS_DIAS })) === "OK";
  }
  async contar(c: string) {
    const [n] = await this.r.pipeline().incr(`compa:cuenta:${c}`).expire(`compa:cuenta:${c}`, DOS_DIAS).exec<[number, number]>();
    return Number(n);
  }
  async grupos() { return (await this.r.smembers(this.lista)).map(String); }
  async borrar(g: string) {
    // La versión sube en lugar de borrarse: así una escritura en curso no revive lo borrado.
    await this.r.multi().del(this.estado(g), this.chat(g)).incr(this.version(g)).srem(this.lista, g).exec();
  }
  async mudar(viejo: string, nuevo: string) {
    const e = await this.leer(viejo);
    const chat = await this.mensajes(viejo);
    await this.actualizar(nuevo, (n) => { if (n.personas.length === 0) Object.assign(n, e, { id: nuevo }); });
    if (chat.length) await this.r.lpush(this.chat(nuevo), ...chat.reverse().map((m) => JSON.stringify(m)));
    await this.borrar(viejo);
  }
}

let unico: Almacen | undefined;

/** Redis si está configurado; en desarrollo, memoria del proceso; en producción sin Redis, nada. */
export function almacen(): Almacen | undefined {
  if (unico) return unico;
  const { redisUrl, redisToken } = config();
  if (redisUrl && redisToken) unico = new AlmacenRedis(new Redis({ url: redisUrl, token: redisToken, automaticDeserialization: false }));
  else if (process.env.NODE_ENV !== "production") unico = new AlmacenMemoria();
  return unico;
}

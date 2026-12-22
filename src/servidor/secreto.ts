import { createHash, createHmac, timingSafeEqual } from "node:crypto";

const huella = (x: string) => createHash("sha256").update(x).digest();
export const mismoSecreto = (recibido: string | null, esperado: string) =>
  recibido !== null && timingSafeEqual(huella(recibido), huella(esperado));

/** Se deriva del token del bot, así no hay otra clave que guardar. */
export const secretoWebhook = (tokenBot: string) => createHmac("sha256", tokenBot).update("compa-webhook").digest("hex");

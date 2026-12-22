import { createHash, timingSafeEqual } from "node:crypto";

const huella = (x: string) => createHash("sha256").update(x).digest();
export const mismoSecreto = (recibido: string | null, esperado: string) =>
  recibido !== null && timingSafeEqual(huella(recibido), huella(esperado));

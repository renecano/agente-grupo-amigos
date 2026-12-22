import type { Persona } from "@/nucleo/tipos";

export const AMIGOS: Persona[] = [
  { id: "ana", nombre: "Ana" },
  { id: "beto", nombre: "Beto" },
  { id: "caro", nombre: "Caro" },
  { id: "dani", nombre: "Dani" },
];

/** Conversación inventada. Las respuestas de Compa no están escritas: se calculan. */
export const HISTORIA: [autorId: string, texto: string][] = [
  ["ana", "¿Hacemos carne asada?"],
  ["ana", "@compa busca fecha para la carne asada: viernes, sábado, domingo"],
  ["beto", "@compa puedo viernes y sábado"],
  ["caro", "@compa puedo sábado, no puedo viernes"],
  ["dani", "@compa puedo sábado y domingo"],
  ["ana", "@compa puedo viernes y sábado"],
  ["ana", "@compa fija el plan carne asada el sábado en casa de Beto"],
  ["beto", "@compa pagué 1200 de la carne"],
  ["caro", "@compa pagué 360 de las bebidas entre Ana, Beto y Caro"],
  ["dani", "@compa ¿quién debe qué?"],
  ["dani", "@compa le pagué 300 a Beto"],
  ["beto", "@compa confirmo"],
  ["caro", "@compa acuerdo: quien cancele el mismo día paga las bebidas"],
  ["dani", "@compa acepto"],
];

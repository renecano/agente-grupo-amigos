import { ErrorDeGrupo, type Estado } from "./tipos";

const TOPE = 1_000_000_000; // diez millones de pesos

export function aCentavos(pesos: number): number {
  const centavos = Math.round(pesos * 100);
  if (!Number.isFinite(pesos) || centavos <= 0) throw new ErrorDeGrupo("El monto tiene que ser mayor que cero.");
  if (centavos > TOPE) throw new ErrorDeGrupo("Ese monto es demasiado grande para las cuentas de un grupo.");
  if (Math.abs(pesos * 100 - centavos) > 1e-4) throw new ErrorDeGrupo("Usa como máximo dos decimales.");
  return centavos;
}

export function pesos(centavos: number): string {
  const signo = centavos < 0 ? "-" : "";
  const abs = Math.abs(centavos);
  const enteros = Math.floor(abs / 100).toString().replace(/\B(?=(\d{3})+$)/g, ",");
  const resto = abs % 100;
  return `${signo}$${enteros}${resto ? "." + String(resto).padStart(2, "0") : ""}`;
}

/** Reparte sin perder centavos: los que sobran van a las primeras personas de la lista. */
export function repartir(total: number, ids: string[]): Record<string, number> {
  const unicos = [...new Set(ids)];
  if (unicos.length === 0) throw new ErrorDeGrupo("Falta decir entre quiénes se divide.");
  const base = Math.floor(total / unicos.length);
  const sobra = total - base * unicos.length;
  return Object.fromEntries(unicos.map((id, i) => [id, base + (i < sobra ? 1 : 0)]));
}

/** Positivo: le deben. Negativo: debe. La suma siempre es cero. */
export function saldos(estado: Estado): Record<string, number> {
  const s: Record<string, number> = Object.fromEntries(estado.personas.map((p) => [p.id, 0]));
  const sumar = (id: string, n: number) => { s[id] = (s[id] ?? 0) + n; };
  for (const g of estado.gastos) {
    if (g.anuladoPor) continue;
    sumar(g.pagadorId, g.total);
    for (const [id, parte] of Object.entries(g.partes)) sumar(id, -parte);
  }
  for (const p of estado.pagos) {
    if (p.estado !== "confirmado") continue;
    sumar(p.deId, p.monto);
    sumar(p.aId, -p.monto);
  }
  return s;
}

export interface Transferencia { deId: string; aId: string; monto: number }

/** Salda todo con pocas transferencias (a lo más, personas - 1). */
export function liquidar(saldo: Record<string, number>): Transferencia[] {
  const orden = (a: [string, number], b: [string, number]) => b[1] - a[1] || a[0].localeCompare(b[0]);
  const acreedores = Object.entries(saldo).filter(([, n]) => n > 0).sort(orden);
  const deudores = Object.entries(saldo).filter(([, n]) => n < 0).map(([id, n]) => [id, -n] as [string, number]).sort(orden);
  const salida: Transferencia[] = [];
  let i = 0;
  let j = 0;
  while (i < deudores.length && j < acreedores.length) {
    const d = deudores[i]!;
    const a = acreedores[j]!;
    const monto = Math.min(d[1], a[1]);
    salida.push({ deId: d[0], aId: a[0], monto });
    d[1] -= monto;
    a[1] -= monto;
    if (d[1] === 0) i++;
    if (a[1] === 0) j++;
  }
  return salida;
}

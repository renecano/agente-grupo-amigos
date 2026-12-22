import { describe, expect, it } from "vitest";
import { aCentavos, liquidar, pesos, repartir, saldos } from "@/nucleo/cuentas";
import { grupo } from "./apoyo";

describe("cuentas", () => {
  it("reparte sin perder centavos", () => {
    expect(repartir(10000, ["a", "b", "c"])).toEqual({ a: 3334, b: 3333, c: 3333 });
  });
  it("rechaza montos que no son dinero", () => {
    for (const malo of [0, -5, NaN, Infinity, 1.234, 1e12]) expect(() => aCentavos(malo)).toThrow();
    expect(aCentavos(19.99)).toBe(1999);
    expect(aCentavos(1.1)).toBe(110);
  });
  it("escribe pesos", () => {
    expect(pesos(123456789)).toBe("$1,234,567.89");
    expect(pesos(-5)).toBe("-$0.05");
    expect(pesos(120000)).toBe("$1,200");
  });
  it("los saldos suman cero y la liquidación los deja en cero, con datos al azar", () => {
    let semilla = 7;
    const azar = (n: number) => (semilla = (semilla * 48271) % 2147483647) % n;
    for (let caso = 0; caso < 200; caso++) {
      const e = grupo("A", "B", "C", "D", "E");
      const ids = e.personas.map((p) => p.id);
      for (let i = 0; i < 8; i++) {
        const total = 1 + azar(500000);
        const entre = ids.filter(() => azar(2) === 1);
        e.gastos.push({ id: `g${i}`, concepto: "x", total, pagadorId: ids[azar(5)]!, partes: repartir(total, entre.length ? entre : ids), registradoPor: "a", fecha: "2027-01-01" });
      }
      const s = saldos(e);
      expect(Object.values(s).reduce((a, b) => a + b, 0)).toBe(0);
      const pagos = liquidar(s);
      expect(pagos.length).toBeLessThan(ids.length);
      for (const t of pagos) { s[t.deId]! += t.monto; s[t.aId]! -= t.monto; }
      expect(Object.values(s).every((n) => n === 0)).toBe(true);
    }
  });
});

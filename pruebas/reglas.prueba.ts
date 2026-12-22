import { describe, expect, it } from "vitest";
import { AMIGOS, HISTORIA } from "@/componentes/historia";
import { liquidar, saldos } from "@/nucleo/cuentas";
import { responderConReglas } from "@/nucleo/reglas";
import { estadoVacio } from "@/nucleo/tipos";
import { como, dicho, grupo } from "./apoyo";

describe("intérprete de reglas", () => {
  it("la historia de la demo termina como debe", () => {
    const e = { ...estadoVacio("demo"), personas: AMIGOS.map((p) => ({ ...p })) };
    for (const [autor, texto] of HISTORIA) {
      if (!texto.startsWith("@compa")) continue;
      expect(responderConReglas(e, texto.replace("@compa", ""), como(autor))).not.toMatch(/No entendí|No reconozco|Dame|\([a-z]+\d+\)/);
    }
    expect(e.planes[0]).toMatchObject({ titulo: "carne asada", fecha: "2027-01-09", lugar: "casa de Beto" });
    expect(e.encuestas[0]!.respuestas).toMatchObject({ caro: { "2027-01-09": true, "2027-01-08": false } });
    expect(e.gastos.map((g) => g.concepto)).toEqual(["carne", "bebidas"]);
    expect(saldos(e)).toEqual({ ana: -42000, beto: 48000, caro: -6000, dani: 0 });
    expect(liquidar(saldos(e))).toHaveLength(2);
    expect(e.acuerdos[0]!.aceptadoPor).toEqual(["caro", "dani"]);
  });
  it("si no reconoce a alguien de la lista, no divide mal", () => {
    const e = grupo("Ana", "Beto");
    expect(responderConReglas(e, "pagué 300 de tacos entre Ana y Zoe", como("ana"))).toMatch(/No reconozco/);
    expect(e.gastos).toHaveLength(0);
  });
  it("distingue pagar a alguien de pagar algo", () => {
    const e = grupo("Ana", "Beto");
    responderConReglas(e, "pagué $1,250.50 de la cena", como("ana"));
    responderConReglas(e, "ya le pagué 100 a Ana", como("beto"));
    expect(e.gastos[0]!.total).toBe(125050);
    expect(e.pagos[0]).toMatchObject({ deId: "beto", aId: "ana", monto: 10000, estado: "pendiente" });
    responderConReglas(e, "no confirmo", como("ana"));
    expect(e.pagos[0]!.estado).toBe("rechazado");
  });
  it("pide el nombre completo cuando hay dos personas iguales", () => {
    const e = grupo("Ana López", "Ana Ruiz", "Beto");
    expect(responderConReglas(e, "le pagué 100 a Ana", como("beto"))).toMatch(/más de una/);
    expect(responderConReglas(e, "le pagué 100 a Ana Ruiz", como("beto"))).toMatch(/Ana Ruiz/);
  });
  it("busca en lo que se habló", () => {
    const e = grupo("Ana");
    expect(responderConReglas(e, "busca hielo", como("ana", [dicho("m1", "ana", "yo llevo el HIELO")]))).toMatch(/yo llevo el HIELO/);
  });
});

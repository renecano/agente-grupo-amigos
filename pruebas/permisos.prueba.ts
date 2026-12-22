import { describe, expect, it } from "vitest";
import { saldos } from "@/nucleo/cuentas";
import { ejecutar } from "@/nucleo/herramientas";
import { como, dicho, grupo } from "./apoyo";

const conGasto = () => {
  const e = grupo("Ana", "Beto", "Caro");
  ejecutar(e, "registrar_gasto", { concepto: "cena", total: 300, pagador_id: "ana" }, como("beto"));
  return e;
};

describe("un agente con varios dueños", () => {
  it("un pago dicho por quien debe espera confirmación de quien recibe", () => {
    const e = conGasto();
    ejecutar(e, "registrar_pago", { de_id: "beto", a_id: "ana", monto: 100 }, como("beto"));
    expect(saldos(e).beto).toBe(-10000);
    const pago_id = e.pagos[0]!.id;
    expect(() => ejecutar(e, "responder_pago", { pago_id, recibido: true }, como("beto"))).toThrow(/Solo Ana/);
    ejecutar(e, "responder_pago", { pago_id, recibido: true }, como("ana"));
    expect(saldos(e).beto).toBe(0);
    expect(() => ejecutar(e, "responder_pago", { pago_id, recibido: true }, como("ana"))).toThrow(/ya está/);
  });
  it("un tercero no puede declarar pagos ni anular gastos ajenos", () => {
    const e = conGasto();
    expect(() => ejecutar(e, "registrar_pago", { de_id: "beto", a_id: "ana", monto: 100 }, como("caro"))).toThrow();
    expect(() => ejecutar(e, "anular_gasto", { gasto_id: e.gastos[0]!.id }, como("caro"))).toThrow(/solo lo puede anular Beto o Ana/);
  });
  it("citar un mensaje pone el cambio a nombre de quien lo escribió", () => {
    const e = grupo("Ana", "Beto");
    ejecutar(e, "guardar_acuerdo", { texto: "Puntuales" }, como("ana"));
    const acuerdo_id = e.acuerdos[0]!.id;
    const ctx = como("ana", [dicho("m1", "beto", "va, acepto")]);
    ejecutar(e, "responder_acuerdo", { acuerdo_id, acepta: true, mensaje_id: "m1" }, ctx);
    expect(e.acuerdos[0]!.aceptadoPor).toEqual(["ana", "beto"]);
    expect(() => ejecutar(e, "responder_acuerdo", { acuerdo_id, acepta: true, mensaje_id: "m99" }, ctx)).toThrow(/No encuentro/);
  });
  it("rechaza campos inventados, como un autor puesto a mano", () => {
    const e = conGasto();
    expect(() => ejecutar(e, "guardar_acuerdo", { texto: "x", actor_id: "beto" }, como("ana"))).toThrow(/inválidos/);
    expect(() => ejecutar(e, "constructor", {}, como("ana"))).toThrow(/No existe/);
  });
  it("las partes desiguales tienen que sumar el total", () => {
    const e = grupo("Ana", "Beto");
    const partes = [{ persona_id: "ana", monto: 100 }, { persona_id: "beto", monto: 150 }];
    expect(() => ejecutar(e, "registrar_gasto", { concepto: "x", total: 300, pagador_id: "ana", partes }, como("ana"))).toThrow(/suman \$250/);
    ejecutar(e, "registrar_gasto", { concepto: "x", total: 250, pagador_id: "ana", partes }, como("ana"));
    expect(saldos(e)).toEqual({ ana: 15000, beto: -15000 });
  });
  it("reclamar un invitado conserva las cuentas", () => {
    const e = grupo("Ana", "Beto");
    ejecutar(e, "agregar_invitado", { nombre: "Luis" }, como("ana"));
    const inv = e.personas.at(-1)!.id;
    ejecutar(e, "registrar_gasto", { concepto: "x", total: 90, pagador_id: "ana", entre: ["ana", "beto", inv] }, como("ana"));
    e.personas.push({ id: "luis", nombre: "Luis" });
    ejecutar(e, "reclamar_invitado", { invitado_id: inv }, como("luis"));
    expect(saldos(e)).toEqual({ ana: 6000, beto: -3000, luis: -3000 });
  });
});

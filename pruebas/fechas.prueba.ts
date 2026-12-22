import { describe, expect, it } from "vitest";
import { hoyEn, leerFechas, ordenarFechas, todosPueden, validarFecha } from "@/nucleo/fechas";
import { HOY } from "./apoyo";

describe("fechas", () => {
  it("lee fechas en español", () => {
    expect(leerFechas("viernes, sábado y domingo", HOY)).toEqual(["2027-01-08", "2027-01-09", "2027-01-10"]);
    expect(leerFechas("el sábado 9 de enero o 2027-02-14", HOY)).toEqual(["2027-01-09", "2027-02-14"]);
    expect(leerFechas("mañana y pasado mañana", HOY)).toEqual(["2027-01-05", "2027-01-06"]);
  });
  it("una fecha que ya pasó este año es del siguiente, y el lunes no es hoy", () => {
    expect(leerFechas("2 de enero", HOY)).toEqual(["2028-01-02"]);
    expect(leerFechas("lunes", HOY)).toEqual(["2027-01-11"]);
  });
  it("rechaza fechas que no existen", () => {
    expect(() => validarFecha("2027-02-30")).toThrow();
    expect(() => leerFechas("31 de febrero", HOY)).toThrow();
  });
  it("usa el día del grupo, no el de UTC", () => {
    expect(hoyEn("America/Mexico_City", new Date("2027-01-05T03:00:00Z"))).toBe("2027-01-04");
  });
  it("solo dice que todos pueden si todos contestaron que sí", () => {
    const e = { id: "f1", titulo: "x", opciones: ["2027-01-08", "2027-01-09"], participantes: ["a", "b"], respuestas: { a: { "2027-01-08": true, "2027-01-09": true }, b: { "2027-01-09": true } } };
    const [primera, segunda] = ordenarFechas(e);
    expect(primera!.fecha).toBe("2027-01-09");
    expect(todosPueden(e, primera!)).toBe(true);
    expect(todosPueden(e, segunda!)).toBe(false);
    expect(segunda!.faltan).toEqual(["b"]);
  });
});

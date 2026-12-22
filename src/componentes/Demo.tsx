"use client";

import { useEffect, useReducer, useRef, useState } from "react";
import { hoyEn } from "@/nucleo/fechas";
import { responderConReglas } from "@/nucleo/reglas";
import { estadoVacio, type Estado, type Mensaje } from "@/nucleo/tipos";
import { AMIGOS, HISTORIA } from "./historia";
import { Memoria } from "./Memoria";

interface Demo { estado: Estado; mensajes: Mensaje[]; paso: number }
type Accion = { tipo: "decir"; autorId: string; texto: string; fecha: string; hoy: string; historia?: boolean } | { tipo: "reiniciar" };

const inicial = (): Demo => ({ estado: { ...estadoVacio("demo", "Los de siempre"), personas: AMIGOS.map((p) => ({ ...p })) }, mensajes: [], paso: 0 });
const MENCION = /@compa(?!\w)/gi;

function reductor(d: Demo, a: Accion): Demo {
  if (a.tipo === "reiniciar") return inicial();
  const estado = structuredClone(d.estado);
  const n = d.mensajes.length;
  const autor = AMIGOS.find((p) => p.id === a.autorId)!;
  const mensajes: Mensaje[] = [...d.mensajes, { id: `m${n}`, autorId: a.autorId, autor: autor.nombre, texto: a.texto, fecha: a.fecha }];
  if (a.texto.search(MENCION) >= 0) {
    // La búsqueda no debe encontrar la propia pregunta.
    const texto = responderConReglas(estado, a.texto.replace(MENCION, " "), { solicitanteId: a.autorId, hoy: a.hoy, mensajes: d.mensajes });
    mensajes.push({ id: `m${n + 1}`, autorId: "compa", autor: "Compa", texto, fecha: a.fecha });
  }
  return { estado, mensajes, paso: d.paso + (a.historia ? 1 : 0) };
}

export function Demo() {
  const [demo, despachar] = useReducer(reductor, undefined, inicial);
  const [quien, setQuien] = useState("ana");
  const [texto, setTexto] = useState("");
  const [corriendo, setCorriendo] = useState(false);
  const chat = useRef<HTMLOListElement>(null);
  const terminada = demo.paso >= HISTORIA.length;

  const decir = (autorId: string, contenido: string, historia = false) => {
    const ahora = new Date();
    despachar({ tipo: "decir", autorId, texto: contenido, fecha: ahora.toISOString(), hoy: hoyEn("America/Mexico_City", ahora), historia });
  };

  useEffect(() => {
    if (!corriendo) return;
    const siguiente = HISTORIA[demo.paso];
    if (!siguiente) { setCorriendo(false); return; }
    const reloj = setTimeout(() => decir(siguiente[0], siguiente[1], true), demo.paso === 0 ? 150 : 1500);
    return () => clearTimeout(reloj);
  }, [corriendo, demo.paso]);

  useEffect(() => {
    chat.current?.scrollTo({ top: chat.current.scrollHeight });
  }, [demo.mensajes.length]);

  return (
    <section className="demo" aria-label="Demostración con un chat simulado">
      <p className="aviso">
        <strong>Chat simulado.</strong> Estas personas son inventadas y aquí contesta un intérprete de reglas, sin modelo de IA. El bot de Telegram está programado, pero no conectado; usa este mismo código para las cuentas y los permisos.
      </p>
      <div className="mesa">
        <div className="chat">
          <div className="chat-cabeza">
            <div>
              <h2>Los de siempre</h2>
              <p>Ana, Beto, Caro, Dani y Compa</p>
            </div>
            <div className="controles">
              {!terminada && <button type="button" className="principal" onClick={() => setCorriendo(!corriendo)}>{corriendo ? "Pausar" : demo.paso ? "Seguir" : "Ver la historia"}</button>}
              {demo.mensajes.length > 0 && <button type="button" onClick={() => { setCorriendo(false); despachar({ tipo: "reiniciar" }); }}>Empezar de nuevo</button>}
            </div>
          </div>
          <ol className="mensajes" ref={chat} aria-live="polite" tabIndex={0} aria-label="Mensajes">
            {demo.mensajes.length === 0 && <li className="vacio">Dale a &ldquo;Ver la historia&rdquo; o escribe algo como <q>@compa pagué 500 de los tacos</q>.</li>}
            {demo.mensajes.map((m) => (
              <li key={m.id} className="mensaje" data-de={m.autorId}>
                <span className="autor">{m.autor}</span>
                <p>{m.texto}</p>
              </li>
            ))}
          </ol>
          <form
            className="escribir"
            onSubmit={(ev) => {
              ev.preventDefault();
              if (!texto.trim()) return;
              setCorriendo(false);
              decir(quien, texto.trim().slice(0, 500));
              setTexto("");
            }}
          >
            <fieldset>
              <legend>Escribes como</legend>
              {AMIGOS.map((p) => (
                <label key={p.id} data-de={p.id}>
                  <input type="radio" name="quien" value={p.id} checked={quien === p.id} onChange={() => setQuien(p.id)} />
                  {p.nombre}
                </label>
              ))}
            </fieldset>
            <div className="renglon">
              <input aria-label="Mensaje" value={texto} onChange={(ev) => setTexto(ev.target.value)} placeholder="@compa ayuda" maxLength={500} autoComplete="off" />
              <button type="submit" className="principal">Enviar</button>
            </div>
          </form>
        </div>
        <Memoria estado={demo.estado} />
      </div>
    </section>
  );
}

import { liquidar, pesos, saldos } from "@/nucleo/cuentas";
import { fechaBonita, ordenarFechas, todosPueden } from "@/nucleo/fechas";
import { nombreDe, type Estado } from "@/nucleo/tipos";

export function Memoria({ estado }: { estado: Estado }) {
  const saldo = saldos(estado);
  const tope = Math.max(1, ...Object.values(saldo).map(Math.abs));
  const transferencias = liquidar(saldo);
  const pendientes = estado.pagos.filter((p) => p.estado === "pendiente");
  const consulta = estado.encuestas.at(-1);
  const planes = estado.planes.filter((p) => !p.cancelado);

  return (
    <aside className="memoria" aria-label="Memoria del grupo">
      <h2>Lo que Compa recuerda</h2>

      <section>
        <h3>Cuentas</h3>
        <ul className="saldos">
          {estado.personas.map((p) => {
            const n = saldo[p.id] ?? 0;
            return (
              <li key={p.id} data-de={p.id}>
                <span>{p.nombre}</span>
                <span className="barra" aria-hidden="true"><i className={n < 0 ? "debe" : "recibe"} style={{ width: `${(Math.abs(n) / tope) * 50}%` }} /></span>
                <span className="monto">{n === 0 ? "a mano" : n > 0 ? `le deben ${pesos(n)}` : `debe ${pesos(-n)}`}</span>
              </li>
            );
          })}
        </ul>
        {transferencias.length > 0 && (
          <ul className="notas">
            {transferencias.map((t) => <li key={`${t.deId}-${t.aId}`}>{nombreDe(estado, t.deId)} le paga <b>{pesos(t.monto)}</b> a {nombreDe(estado, t.aId)}</li>)}
          </ul>
        )}
        {pendientes.map((p) => <p key={p.id} className="pendiente">Falta que {nombreDe(estado, p.aId)} confirme {pesos(p.monto)} de {nombreDe(estado, p.deId)}</p>)}
      </section>

      <section>
        <h3>Fechas</h3>
        {!consulta ? <p className="nada">Sin consultas abiertas.</p> : (
          <>
            <p className="tema">{consulta.titulo}</p>
            <ul className="fechas">
              {ordenarFechas(consulta).map((r) => (
                <li key={r.fecha} className={todosPueden(consulta, r) ? "gana" : undefined}>
                  <span>{fechaBonita(r.fecha)}</span>
                  <span>{todosPueden(consulta, r) ? "todos pueden" : `${r.si.length} de ${consulta.participantes.length}`}</span>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>

      <section>
        <h3>Planes</h3>
        {planes.length === 0 ? <p className="nada">Nada en puerta.</p> : (
          <ul className="notas">
            {planes.map((p) => <li key={p.id}><b>{p.titulo}</b>{p.fecha && `, ${fechaBonita(p.fecha)}`}{p.lugar && `, en ${p.lugar}`}</li>)}
          </ul>
        )}
      </section>

      <section>
        <h3>Acuerdos</h3>
        {estado.acuerdos.length === 0 ? <p className="nada">Ninguno todavía.</p> : (
          <ul className="notas">
            {estado.acuerdos.map((a) => <li key={a.id}>{a.texto}<small>Aceptan: {a.aceptadoPor.map((x) => nombreDe(estado, x)).join(", ")}</small></li>)}
          </ul>
        )}
      </section>
    </aside>
  );
}

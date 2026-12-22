import { Demo } from "@/componentes/Demo";

export default function Pagina() {
  return (
    <main>
      <header className="entrada">
        <p className="marca">Compa</p>
        <h1>Un agente que es de todo el grupo, no de una sola persona.</h1>
        <p className="bajada">
          Pensado para vivir en su chat de Telegram. Lleva las cuentas, encuentra el día en que todos pueden y recuerda lo que acordaron.
        </p>
      </header>
      <Demo />
      <section className="reglas" aria-labelledby="reglas">
        <h2 id="reglas">Cuando un agente tiene varios dueños</h2>
        <dl>
          <div><dt>Nadie habla por otro</dt><dd>Tu voto de fecha y tu &ldquo;acepto&rdquo; salen de un mensaje tuyo. El código revisa quién lo escribió; el modelo no lo decide.</dd></div>
          <div><dt>Un pago necesita dos versiones</dt><dd>Si dices que ya pagaste, la deuda baja cuando la otra persona lo confirma.</dd></div>
          <div><dt>La memoria está a la vista</dt><dd>Cualquiera puede preguntar qué recuerda. Un administrador del grupo puede borrarlo todo.</dd></div>
        </dl>
      </section>
    </main>
  );
}

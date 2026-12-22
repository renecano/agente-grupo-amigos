# Compa, el agente de tu grupo de amigos

Un bot de Telegram que vive en el chat de un grupo y tiene una memoria que es de todos. Lleva la cuenta de quién debe qué, encuentra la fecha en que todos pueden, organiza planes y recuerda lo que se acordó.

El experimento es un agente que pertenece a varias personas a la vez, en lugar de a una sola.

![La demo: un chat simulado y, al lado, lo que Compa recuerda](docs/demo.png)

**Estado:** la demo está en línea. El bot de Telegram está programado y probado con simulaciones, pero no se ha conectado a Telegram ni a Claude reales.

## Probar la demo

Está en línea en **https://agente-grupo-amigos.vercel.app**. Para correrla en tu computadora:

```bash
npm install
npm run dev
```

Abre http://localhost:3000. No necesita llaves ni cuentas. La demo es un **chat simulado**: las personas son inventadas y contesta un intérprete de reglas, sin modelo de IA. Las cuentas, las fechas y los permisos son el mismo código que usa el bot.

## Qué cambia cuando el agente tiene varios dueños

El modelo propone cambios y el código decide si valen (`src/nucleo/herramientas.ts`). Cada cambio tiene un responsable, que siempre es quien escribió el mensaje. Si el modelo quiere anotar algo que dijo otra persona, tiene que citar ese mensaje.

| Acción | Quién puede |
| --- | --- |
| Decir qué días puedo, aceptar un acuerdo | Solo yo |
| Decir que ya pagué | Yo, pero la deuda baja cuando confirma quien recibe |
| Registrar un gasto o crear un plan | Cualquiera |
| Anular un gasto | Quien lo registró o quien lo pagó |
| Ver la memoria | Cualquiera del grupo |
| Borrar toda la memoria | Un administrador del grupo |

## Cómo funciona

```
Telegram → /api/telegram → guarda el mensaje → ¿le hablan a Compa?
                                                  └ sí → Claude ⇄ herramientas → respuesta
```

- **`src/nucleo`**: dinero en centavos, fechas, permisos e intérprete de reglas. Sin red, así que también corre en el navegador.
- **`src/servidor`**: Telegram, Claude y la memoria en Redis. Las escrituras son atómicas, para que dos mensajes simultáneos no se pisen.
- **`src/app`** y **`src/componentes`**: la demo y las rutas del bot.

Compa guarda los mensajes del grupo, pero solo contesta (y solo gasta en Claude) cuando lo mencionan, responden a un mensaje suyo o usan un comando. Sin `ANTHROPIC_API_KEY`, o al llegar al límite diario, contesta con el intérprete de reglas.

## Ponerlo en Telegram

1. **Crea el bot.** En [@BotFather](https://t.me/BotFather), usa `/newbot`. Luego usa `/setprivacy` y elige **Disable**; si no, el bot solo ve los mensajes dirigidos a él.
2. **Despliega.** Importa este repositorio en [Vercel](https://vercel.com/new). La demo funciona sin configurar nada más.
3. **Agrega la memoria.** En el proyecto de Vercel, abre Storage y conecta una base Redis de Upstash. Las variables se agregan solas. Las claves empiezan con `compa:`, así que puede compartir base con otro proyecto.
4. **Agrega el token** del bot en Vercel como `TELEGRAM_BOT_TOKEN` y vuelve a desplegar. `ANTHROPIC_API_KEY` y el resto de `.env.example` son opcionales.
5. **Conecta el webhook.** Abre `https://tu-app.vercel.app/api/conectar`. Dice si todo quedó listo o qué falta.
6. **Agrégalo al grupo** y escribe `/ayuda`.

Cualquiera puede agregar un bot de Telegram a su grupo. Para que solo funcione en los tuyos, pon sus ids en `CHATS_PERMITIDOS`. `MAX_TURNOS_GRUPO` y `MAX_TURNOS_TOTAL` limitan cuántas veces al día se llama a Claude.

El modelo por omisión es `claude-opus-5-6`, que requiere retención de datos de 30 días en Anthropic. Se cambia con `ANTHROPIC_MODEL`.

## Pruebas

```bash
npm test
npm run typecheck
```

Cubren el reparto sin perder centavos, la liquidación de deudas con datos al azar, los permisos, envíos repetidos de Telegram, el ciclo de herramientas con un Claude simulado y la historia completa de la demo.

## Límites conocidos

- Solo maneja pesos mexicanos.
- Recuerda los últimos 2,000 mensajes del grupo; las cuentas, planes y acuerdos no caducan.
- Si alguien edita o borra un mensaje en Telegram, Compa conserva el original.
- El recordatorio de un plan llega un día antes, alrededor de las 10 de la mañana (hora del centro de México).
- Sacar al bot del grupo no borra su memoria. Usa antes `/borrar_memoria`.

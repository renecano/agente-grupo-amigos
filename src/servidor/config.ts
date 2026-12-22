const limpio = (nombre: string) => process.env[nombre]?.trim() || undefined;
const numero = (nombre: string, omision: number) => {
  const n = Number(limpio(nombre) ?? omision);
  return Number.isInteger(n) && n >= 0 ? n : omision;
};

/** Se lee en cada petición para que las pruebas puedan cambiar el entorno. */
export const config = () => ({
  tokenBot: limpio("TELEGRAM_BOT_TOKEN"),
  usuarioBot: limpio("TELEGRAM_BOT_USERNAME")?.replace(/^@/, ""),
  secretoWebhook: limpio("TELEGRAM_WEBHOOK_SECRET"),
  secretoCron: limpio("CRON_SECRET"),
  redisUrl: limpio("UPSTASH_REDIS_REST_URL") ?? limpio("KV_REST_API_URL"),
  redisToken: limpio("UPSTASH_REDIS_REST_TOKEN") ?? limpio("KV_REST_API_TOKEN"),
  llaveClaude: limpio("ANTHROPIC_API_KEY"),
  modelo: limpio("ANTHROPIC_MODEL") ?? "claude-opus-5-6",
  chatsPermitidos: limpio("CHATS_PERMITIDOS")?.split(",").map((x) => x.trim()).filter(Boolean),
  maxTurnosGrupo: numero("MAX_TURNOS_GRUPO", 50),
  maxTurnosTotal: numero("MAX_TURNOS_TOTAL", 200),
  zona: limpio("ZONA_HORARIA") ?? "America/Mexico_City",
});

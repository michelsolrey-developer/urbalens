function required(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Falta la variable de entorno ${name}. Revisa .env.example.`);
  return v;
}

/** Lectura perezosa: el build no falla si una variable solo hace falta en tiempo de ejecución. */
export const env = {
  supabaseUrl: () => required("NEXT_PUBLIC_SUPABASE_URL"),
  supabasePublishableKey: () => required("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"),
  supabaseSecretKey: () => required("SUPABASE_SECRET_KEY"),
  anthropicKey: () => required("ANTHROPIC_API_KEY"),
  anthropicModel: () => process.env.ANTHROPIC_MODEL || "claude-sonnet-5-5",
  /** Modelo rápido y barato para tareas cortas y repetidas (clasificar, extraer, pistas del Gestor IA). */
  anthropicFastModel: () => process.env.ANTHROPIC_FAST_MODEL || "claude-haiku-5-5",
  /** Modo código del agente del panel: las consultas encadenadas se hacen en un guion, sin volver al modelo entre una y otra. */
  agentCodeMode: () => process.env.AGENT_CODE_MODE === "1",
  cronSecret: () => required("CRON_SECRET"),
  geocoderUserAgent: () => process.env.GEOCODER_USER_AGENT || "Urbalens/0.1 (contacto@urbalens.com)",
  siteUrl: () => process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000",
  // Conexión con Gmail (Google Cloud → credenciales OAuth «Aplicación web»). Microsoft, más adelante.
  googleClientId: () => required("GOOGLE_CLIENT_ID"),
  googleClientSecret: () => required("GOOGLE_CLIENT_SECRET"),
  /** Clave de 32 bytes en base64 para cifrar los tokens de las conexiones y firmar el «state» de OAuth. */
  connectionsKey: () => required("CONNECTIONS_KEY"),
  /** Opcional: tema de Pub/Sub («projects/…/topics/…») para que Gmail avise al instante de cada correo nuevo. */
  googlePubsubTopic: () => process.env.GOOGLE_PUBSUB_TOPIC || null,
  /** Opcional: token secreto que Pub/Sub añade a la URL de aviso (?token=…). */
  pubsubToken: () => process.env.PUBSUB_TOKEN || null,
};

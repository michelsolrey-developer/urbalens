/**
 * Datos legales de la empresa para la política de privacidad y el encargo de tratamiento.
 * PENDIENTE: completar con los datos reales de la sociedad antes de cobrar.
 */
export const COMPANY = {
  name: "[PENDIENTE: razón social de la empresa titular de Urbalens]",
  nif: "[PENDIENTE: NIF]",
  address: "[PENDIENTE: domicilio social]",
  privacyEmail: "[PENDIENTE: email de privacidad, p. ej. privacidad@urbalens.com]",
  policyVersion: "1.0",
  policyDate: "4 de noviembre de 2026",
  processors: [
    { name: "Supabase", purpose: "base de datos y autenticación" },
    { name: "Vercel", purpose: "alojamiento y ejecución de la web" },
    { name: "Anthropic", purpose: "modelos de IA de los agentes (informes, anuncios, mensajes y contratos); no usa los datos para entrenar sus modelos según sus condiciones comerciales" },
    { name: "Proveedor de pagos (Stripe, cuando se active el cobro)", purpose: "cobro de los planes" },
  ],
};

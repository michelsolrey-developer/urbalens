# Urbalens · reglas del proyecto

- **Commit y push a GitHub (`main`) después de cada cambio en la web.** Un commit por cambio coherente, mensaje en español que explique qué y por qué. Autor: Michel Soler Reyes <michelsolrey@gmail.com>.
- Antes de cada commit: `npm run typecheck`, `npm run lint` (sin errores) y `npm test`. Si tocas rutas o dependencias, también `npm run build`.
- Cada push a `main` despliega en Vercel (producción). Comprueba que el despliegue queda en READY.
- Migraciones de base de datos: un archivo en `supabase/migrations/` por cambio, y aplicado en el proyecto Supabase `urbalens` (kpnzyraggcpyjxfheyiy).
- Secretos solo en variables de entorno de Vercel; nunca en el código ni en el chat.
- Textos de la interfaz en español. Urbalens da información con fuente, nunca asesoramiento jurídico.
- Lee `docs/LECCIONES.md` antes de tocar la interfaz y añade ahí cada error que se repita.

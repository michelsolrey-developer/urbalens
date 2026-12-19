# Urbalens · reglas del proyecto

- **Commit y push a GitHub (`main`) después de cada cambio en la web.** Un commit por cambio coherente, mensaje en español que explique qué y por qué. Autor: Michel Soler Reyes <michelsolrey@gmail.com>.
- Antes de cada commit: `npm run typecheck`, `npm run lint` (sin errores) y `npm test`. Si tocas rutas o dependencias, también `npm run build`.
- Cada push a `main` despliega en Vercel (producción). Comprueba que el despliegue queda en READY.
- Migraciones de base de datos: un archivo en `supabase/migrations/` por cambio, y aplicado en el proyecto Supabase `urbalens` (kpnzyraggcpyjxfheyiy).
- Secretos solo en variables de entorno de Vercel; nunca en el código ni en el chat. Única excepción: la clave del reloj de cada minuto (`cron_tick_key`), que se genera y vive cifrada en el Vault de Supabase (decisión de Michel, 2026-12-19).
- Textos de la interfaz en español. Urbalens da información con fuente, nunca asesoramiento jurídico.
- Lee `docs/LECCIONES.md` antes de tocar la interfaz y añade ahí cada error que se repita.
- **Paridad con el agente de IA.** Toda acción nueva del panel tiene su herramienta en el agente de la agencia (consulta, o propuesta que la persona confirma) y pasa por la misma función del servidor, el mismo permiso y el mismo registro. Se declara en `src/lib/agency/agent-coverage.ts`; el test falla si falta.
- **La IA entiende, el código ejecuta.** Para ahorrar coste, latencia y fricción, cada paso que hace la IA y se repite se convierte en código: reglas en datos, plantillas para los mensajes habituales, patrones fijos antes de clasificar con IA. La IA queda para interpretar texto libre y redactar lo que no tiene plantilla.
- **Hecho = probado en cuatro frentes**, en cada cambio y antes de darlo por terminado:
  - *Diseño:* capturas de cada pantalla nueva o tocada en escritorio (1360 px) y móvil (390 px), revisadas una a una, siguiendo las reglas de diseño del panel, con `npm run composicion` sin avisos y la lista de «Revisión de composición» de `docs/LECCIONES.md`, y subidas a la fila «En la app» del lienzo de diseño.
  - *Seguridad:* permiso propio por acción comprobado en el servidor, cada consulta filtrada por la agencia, entradas validadas (ids, longitudes, formatos), nada de secretos en el código; tablas nuevas con RLS y revisión de avisos de Supabase.
  - *Usabilidad:* estado vacío, errores en español que dicen qué hacer, estados de carga, teclado y foco, 44 px en táctil, axe sin errores graves.
  - *Depuración:* sin errores en la consola durante las capturas, tests de la lógica nueva, y tras el despliegue, revisar los errores de ejecución en Vercel.


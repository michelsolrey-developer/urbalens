# Seguridad: aislamiento entre agencias y enlaces públicos

Actualizado el 2026-12-19.

## Aislamiento entre agencias

El servidor usa la clave de servicio de Supabase, que se salta RLS. Por eso el aislamiento se asegura en dos capas:

1. **En el código.** Cada consulta a una tabla con `agency_id` filtra por la agencia de quien llama:
   - `forAgency(agencyId)` (`src/lib/supabase/scoped.ts`) aplica el filtro en select, update y delete. En insert y upsert sella `agency_id` y rechaza las filas de otra agencia.
   - O la consulta lleva su `.eq("agency_id", …)` explícito.
   - O lleva un comentario `// aislado: motivo` cuando el filtro no aplica (el reloj global, el backoffice de plataforma o una búsqueda por token aleatorio).
2. **Test con trinquete.** `src/lib/security/isolation.test.ts` busca consultas sin ninguna de las tres cosas. El recuento por archivo (`isolation-baseline.json`) solo puede bajar; si un archivo mejora, hay que bajar su número. Se regenera con `UL_ISOLATION_BASELINE=1 npx vitest run src/lib/security`.
   - El 2026-12-19 el recuento bajó de 194 a 0. Desde entonces cualquier consulta nueva sin agencia hace fallar los tests.
3. **En la base de datos.** Los miembros (rol `authenticated`) solo leen su agencia mediante políticas RLS que usan `private.is_agency_member()`. La función vive en un esquema que la API no expone. Las tablas sin política están cerradas a propósito: solo accede el servidor.

## Enlaces públicos (sin cuenta)

Portales de visita, propuesta, propietario, subida de documentos, autorización (poder), feed de portales e invitaciones.

- **Token.** Hay dos tipos: 18 bytes aleatorios en base64url (144 bits) o un UUID (las invitaciones). Toda búsqueda por token comprueba el formato antes de consultar.
- **Límite de peticiones.** Toda ruta o acción que escribe desde un enlace público lo tiene (`src/lib/rate-limit.ts`): `linkPrepare` y `uploadLink` por enlace, `ownerLink` y `visitBooking` por IP.
- **Test.** `src/lib/security/public-links.test.ts` comprueba las dos reglas y falla si se añade una ruta nueva sin ellas.

## Secretos de las rutas del servidor

- Las claves del reloj diario (`CRON_SECRET`) y de los avisos de Gmail (`PUBSUB_TOKEN`) se comparan en tiempo constante (`safeEqual`), para no dar pistas por el tiempo de respuesta. El reloj de cada minuto comprueba su clave en el Vault (`cron_tick_ok`).

## Pendiente

- **Protección de contraseñas filtradas** (HaveIBeenPwned) en Supabase Auth. Requiere el plan Pro de Supabase; Michel lo activará al pasar a Pro (decisión del 2026-12-19).

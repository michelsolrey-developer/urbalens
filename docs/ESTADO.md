# Estado del proyecto · nota de traspaso

Actualizado el 3 de noviembre de 2026, después del commit 341c9e0. Esta nota sirve para retomar el trabajo en otra sesión sin depender del historial de la conversación. Las reglas de trabajo están en `CLAUDE.md`, que hay que leer primero.

## Qué hay en producción

- **Despliegue:** Vercel, proyecto `urbalens`. Cada push a `main` despliega en producción. Mientras no haya dominio, la web se sirve en `urbalens-pied.vercel.app`.
- **Base de datos:** Supabase, proyecto `urbalens` (kpnzyraggcpyjxfheyiy), con PostGIS y RLS. Todas las migraciones de `supabase/migrations/` están aplicadas.
- **Landing** (`src/app/page.tsx`, `src/app/landing.css`, `src/components/landing/`):
  - Toma la estructura y las animaciones de legalcap.ai y de inmovilla.com.
  - El revelado progresivo usa IntersectionObserver.
  - También hay franja de fuentes en movimiento, pasos con la maqueta fija, cifras que cuentan hacia arriba y pestañas que rotan solas.
  - Se respeta `prefers-reduced-motion`.
- **Informe de piso** (`src/lib/report/build.ts` y `src/components/ReportView.tsx`):
  - Cruza todas las fuentes y cita de dónde sale cada dato.
  - La lectura de documentos con IA está en `src/lib/ai/documents.ts`.
- **Panel de agencias**:
  - Las páginas están en `src/app/panel/(app)/` y el armazón en `src/components/panel/AppChrome.tsx`, al estilo de inmocms (barra lateral y barra superior).
  - `/panel` es la vista general: tarjetas KPI, tareas de hoy, calendario de caducidades y gráficos.
  - `/panel/inmuebles` es la cartera y `/panel/compartidos` los enlaces enviados.
  - Importar, equipo y ajustes tienen su propia página. Alta y unirse están fuera del grupo y conservan la cabecera pública.
  - La lógica está en `src/lib/agency/`: alertas, importación del CRM, servicio y API.
- **Asistente del panel** (`/panel/asistente`, `src/lib/agency/assistant*.ts`, `src/components/panel/Assistant.tsx`): dirección → finca e inmuebles del Catastro → el agente elige la vivienda y marca que ha comprobado la referencia catastral → se genera el informe → preguntas en streaming que Claude responde solo con el expediente (cacheado en el sistema). Conversaciones en `agency_chats`. Desde el chat se puede añadir la vivienda a la cartera.
- **Cuentas B2C / B2B** (`src/lib/accounts*.ts`, migración `20261104000001_account_types.sql`): cada email es particular o agencia (`profiles.account_type`), fijado al entrar por la pestaña del login. Particulares: validan la vivienda en el Catastro, vista previa sin cuenta, 3 informes completos gratis (`reports.unlocked_at`), informe compartible y descargable en PDF, asistente con 30 preguntas por informe (`report_chats`), área `/cuenta`. Agencias: panel solo para cuentas de agencia; alta con prueba de 30 días y 10 activos (`agencies.plan = 'prueba'`, `trial_ends_at`), después solo lectura; las del piloto (`plan = 'piloto'`) sin límites. El cobro con Stripe está pendiente.
- **Fase 2: agentes de IA y CRM** (migración `20261105000001_crm_contracts.sql`):
  - Ficha del inmueble: aviso de duplicados (misma referencia catastral o inmueble), **agente de anuncios** (ES/CA/EN + ficha técnica con fuente, avisos de lo obligatorio, aprobación registrada), **pedir documentación** (mensaje con lo que falta, por correo o `wa.me`), **borrador de respuesta** a interesados, contactos vinculados, contratos y actividad.
  - CRM propio (`src/lib/agency/crm.ts`): contactos, relación con inmuebles, oportunidades, actividad y tareas. Conexión con CRM existentes: CSV de inmuebles y contactos, feed XML (Kyero y similares, cada noche con el cron `diario`) y API v1 (`assets`, `contacts`, `leads` = oportunidades).
  - **Contratos** (`src/lib/contracts/`): plantillas de alquiler (LAU) y arras **pendientes de revisión por un abogado** (`TEMPLATE_REVIEWED = false`); comprobaciones bloqueantes; el agente redacta y se verifica que no falte ninguna cláusula obligatoria; la persona valida con una lista y queda registrado. Alertas de fianza en el Incasòl, actualización de renta, fin de contrato y plazo de escritura.
  - Legal: `/privacidad` (RGPD y LOPDGDD) y `/encargo-tratamiento` (art. 28). Los datos de la empresa están en `src/lib/legal.ts` como [PENDIENTE].
- **Actividad y revisión** (migración `20261106000001_activity_reviews.sql`, `src/lib/agency/activity.ts`): cada registro guarda quién lo hace (`actor`: persona, ia o sistema) y su sección. Lo manual que ya ocurrió queda hecho; solo una visita o tarea futura queda en la agenda (botón «Hecha», calendario de la Vista general). Lo automático se agrupa por sección y día con un título («Documentación completa recopilada»). Lo que prepara la IA y espera revisión (anuncio sin aprobar, contrato redactado, documento con datos monetarios, personales o financieros) aparece arriba en la ficha y resumido en la Vista general; los contratos no usan la nota simple sin confirmar. Lo que entra por API o feed no necesita revisión.
- **Archivos del inmueble** (migración `20261107000001_agency_files.sql`, `src/lib/agency/files*.ts`): almacén privado `agency-files` (Supabase Storage, solo enlaces firmados). El navegador sube directo con enlace firmado; vídeos hasta 50 MB (máximo del plan gratuito de Supabase), el resto hasta 20 MB. Los documentos (PDF, fotos de documentos, ofimática) se leen con IA si son PDF o imagen, que detecta el tipo y los añade al expediente (con revisión si hay datos sensibles). Las fotos se describen con IA (estancia y lo que se ve) y el agente de anuncios usa esas descripciones. Los originales no se borran mientras la agencia tenga cuenta. Para vídeos más grandes hace falta el plan Pro de Supabase: subir el límite en Storage → Settings, en el almacén y en `MAX_VIDEO`.
- **Agente de documentación** (migración `20261108000001_upload_links.sql`): el certificado energético inscrito en el ICAEN y la ITE no obligatoria se dan por verificados con los datos del informe (`registryEvidence`). Lo demás se pide a quien lo tiene: propietario (cédula, IBI, nota simple, certificado energético) o administrador de fincas (deudas, actas, ITE), con mensaje y **enlace de subida sin cuenta** (`/subir/[token]`, 60 días, 60 archivos) que la IA lee y añade al expediente. Nuevo papel de contacto: administrador de fincas.
- **Representación ante organismos públicos** (migración `20261109000001_representation.sql`, `src/lib/agency/representation*.ts`): el propietario recibe un enlace (`/poder/[token]`) con los pasos y los datos de la agencia (razón social y NIF, en Ajustes) para apoderarla en Represent@ (IBI y cédula) y en el REA (Catastro), o firmar la autorización del IMH. La agencia verifica el poder, prepara cada trámite con los datos del titular y del inmueble, lo presenta en la sede con su propio certificado y anota registro y respuesta. Alertas de trámites sin respuesta en 15 días y de poderes que caducan. Urbalens no guarda certificados.
- **API para CRM:** `/api/v1/assets` y `/api/v1/assets/[ref]`, con autenticación por clave de agencia. En la base de datos solo se guarda el hash de la clave.
- **Informe con la marca de la agencia:** `/r/[token]`, con contador de visitas.
- **Informe para particulares como superasesor** (diciembre de 2026):
  - «¿Sigo adelante?» (`src/lib/report/advisor.ts`): adelante / aclara / para / descártalo, con motivos en contra y a favor, plan ordenado y la línea de que no es asesoramiento jurídico.
  - Imágenes oficiales (`src/lib/report/media-core.ts`, `/api/informe/[id]/imagen`, caché 30 días en Vercel): fachada del Catastro, parcela sobre el PNOA y vistas aéreas antiguas (ICGC en Cataluña, IGN en el resto). Si un servicio no responde, la imagen no sale.
  - Fotos del anuncio revisadas por IA (`/api/reports/[id]/fotos`, columna `reports.photo_review`): hasta 8, no se guardan; lo que se ve cuenta en el veredicto.
  - Pedir el informe escribiendo, dictando o eligiendo (`src/lib/report/request-parse.ts`, `/api/reports/understand` si hace falta la IA).
- **Modo código del agente del panel** (experimental, apagado): con `AGENT_CODE_MODE=1` el agente encadena las consultas de lectura en un guion (programmatic tool calling) y registra «agent timing» para comparar. Antes de activarlo, decidir lo de la retención: esta función no admite retención cero y guarda los datos hasta 30 días.

## Ingesta de fuentes

- Los trabajos están registrados en `src/lib/ingest/index.ts`.
- Se ejecutan con 4 crons (`vercel.json`) por grupos: `diario`, `semanal-a`, `semanal-b` y `semanal-c`.
- El estado de cada fuente queda en la tabla `source_status` y se puede ver en `/fuentes`.

Estado a 3 de noviembre de 2026:

| Fuente | Estado |
|---|---|
| Open Data BCN: pisos turísticos, locales, ruido, ZBE, equipamientos, transportes, obras, renta | OK |
| Bicing, contratación Generalitat, PLACSP, BOE, BDNS | OK |
| `opendata-bcn:habitatges-2na-ma` (precio segunda mano) | 0 filas: el CSV no tiene columnas reconocibles («2014, Dte., Barris»). Hay que adaptar el lector a este formato. |
| `dogc` | 0 filas: hay que revisar el filtro de la consulta SODA. |
| `osm:equipaments` | Falla con HTTP 429 de Overpass. Falta rotar entre servidores o reintentar más espaciado. |
| `tmb` | La última ejecución fue antes de añadir `TMB_APP_ID` y `TMB_APP_KEY` en Vercel. Hay que volver a lanzar el grupo `semanal-c` y comprobarlo. |

Fallos conocidos de las fuentes:

- **Open Data BCN (CKAN):** limita la frecuencia de peticiones. Hay que pedir los datos de uno en uno, con reintentos (`fetchRetry`). Algunos CSV vienen en UTF-16 o Latin-1.
- **Catálogo de Socrata:** el catálogo global no sirve. Hay que usar `/api/catalog/v1` del propio dominio (analisi.transparenciacatalunya.cat).
- **Inundabilidad (SNCZI):** 999 y -9999 significan «sin dato». Barcelona no tiene cobertura, así que el informe lo indica y enlaza a la ACA.
- **AEMET:** los nombres de los campos de normales climatológicas no están verificados. El código los detecta por patrón y el bloque de clima solo se muestra si consigue leerlos. Falta revisar `source_cache` con clave `aemet-normales` después de generar un informe real.
- **GeoPackage:** se lee con sql.js. La ruta al wasm se construye en tiempo de ejecución desde `process.cwd()`, porque Turbopack no debe empaquetarlo.

## Pendiente

1. Comprobar TMB después de lanzar `semanal-c`, y que la vista de transporte del informe lo usa.
2. Hacer que OSM no falle con el 429 de Overpass.
3. Adaptar el lector del precio de vivienda de segunda mano y revisar el filtro del DOGC.
4. Verificar los campos de AEMET con un informe real.
5. Probar el panel con una sesión real de agencia, incluidos los flujos de inicio de sesión e invitación. Hasta ahora solo se ha probado con datos de ejemplo y por API.
6. Dominio (lo comprará Michel): añadirlo en Vercel y poner las URL de redirección en Supabase Auth (Site URL y Redirect URLs, incluida `/auth/callback`).
7. Comprobar en producción que cargan las imágenes del informe, sobre todo las capas antiguas del IGN fuera de Cataluña (nombres de capa sin verificar).
8. Referencia de precio de venta. Desde el 2026-12-08, «¿Es buen precio?» compara el precio por m² con el valor tasado medio del municipio (MIVAU, tabla 4 del boletín; municipios de más de 25.000 habitantes; trimestral). El informe lo llama «valor tasado medio de la zona (tasaciones para hipoteca)», no precio de venta. Se descarga de `cdn.transportes.gob.es` (la web del Ministerio rechaza las peticiones sin navegador) con la tarea `mivau:valor-tasado` (grupo semanal-c), y se guarda en la tabla `valor_tasado`. Pendiente: el Notariado (precio real de compraventa) prohíbe reutilizar sus datos con fines comerciales sin autorización del CGN; Michel tiene el borrador del correo para pedirla. Si la dan, pasa a ser la fuente principal.
9. Más adelante: extensión de Chrome para agentes, que lea la ficha del portal y abra el expediente.

## Cómo trabajar

- **Antes de cada commit:** `npm run typecheck` y `npm test`. Si cambian rutas o dependencias, también `npm run build`.
- **Si `tsc` falla con tipos que ya no existen:** borra `.next/types` y `.next/dev`. Suele pasar después de mover rutas o de arrancar `next dev`.
- **Pruebas locales del panel:** necesitan una sesión de Supabase. Para ver la interfaz basta con una página temporal que pinte `AppChrome` y `Dashboard` con datos de ejemplo; esa página no se sube.
- **`AGENTS.md`:** lo regenera `next dev`. Se deja en el repo.
- **Secretos:** solo en las variables de entorno de Vercel (`vercel env pull .env.local` para trabajar en local). Nunca en el código ni en el chat.
- **Producto:** Urbalens da información con fuente, nunca asesoramiento jurídico. Los textos de la interfaz van en español. De los documentos subidos no se guardan nombres de personas ni DNI.

## Pendiente de pasar a producción · palabra clave «pepino»

Cuando el fundador diga «pepino», hay que llevar a producción lo acordado el 11/11/2026 con maquetas locales (`src/app/panel/zz-v2`, `zz-hr`, `zz-flujos`, fuera de git):

1. **Panel en 5 áreas.** Hoy (aprobaciones, agenda y lo urgente), Inmuebles (ficha con pestañas Expediente, Interesados, Visitas, Anuncio y Contrato), Personas, Agentes y Ajustes. Además, barra «Pregunta o busca» y botón «+ Nuevo».
2. **Agente de interesados.**
   - Conexión con Gmail.
   - Clasificación de correos de portales.
   - Agente de requisitos por inmueble.
   - Borradores de petición de documentación.
   - Revisión de documentos y solvencia (3 × renta).
   - Ranking por inmueble y propuesta de visita con reserva en jornadas.
   - Ajustes en «Agentes» y borrado de documentos a los 30 días.
   - Motor de flujos interno, sin lienzo para la agencia: el lienzo queda para un plan Enterprise.

Antes de empezar, hay que revisar la analítica de uso del backoffice para decidir qué se fusiona o se esconde.

### Avance de «pepino» (diciembre de 2026)

Decidido el 6/12/2026, con maquetas de la sección «Agentes» (`src/app/panel/(app)/zz-agentes`, fuera de git): agentes por proceso (cualificación, documentación y verificación, visitas, anuncios, captación, seguimiento) configurables con instrucciones en texto, «lo que ha entendido», qué hace solo y qué pregunta, conexiones en 3 pasos, ensayo con los últimos 10 correos y mejoras propuestas que la agencia aprueba, con versiones e historial. Límites fijos: nunca discriminar, borrar documentos a los 30 días, nada sin aprobación si así se configura.

- **Hecho:** base para crecer (cola de trabajos `agent_jobs`, conexiones `agency_connections` con el token cifrado, bandeja `agency_inbox_messages`) y conexión con **Gmail / Google Workspace** (solo lectura): cada correo de un portal o de un interesado crea el contacto, la oportunidad y la nota. Ajustes › Correo de la agencia.
- **Pendiente (recordar):** **Outlook / Microsoft 365** (Microsoft Graph). El fundador lo ha dejado para más adelante. También la contraseña de aplicación para otros proveedores y el reenvío.
- **Hecho (2):** sección «Agentes» (catálogo por proceso) y agente de cualificación: instrucciones en texto que la IA convierte en reglas («lo que ha entendido»), bloqueo de criterios discriminatorios (Ley 15/2022), autonomía por acción, versiones con vuelta atrás, ensayo con las últimas 10 oportunidades y propuestas por aprobar (decisión + borrador editable) por cada interesado nuevo que llega por correo.
- **Hecho (3-6):** lectura de adjuntos (nóminas, contratos, DNI, renta) con solo los datos de solvencia y borrado a los 30 días; envío desde Gmail (permiso `gmail.send`: las conexiones anteriores deben volver a conectarse para enviar) con «Aprobar y enviar» y autonomía «automático»; mejoras propuestas semanales con evidencia, bloqueo de criterios protegidos y versión nueva al aceptar; visitas en jornadas (horario de la agencia, enlace de reserva `/visita/[token]` en el borrador, días ya ocupados primero, visita en la agenda y oportunidad a «visita»).
- **Hecho (7):** modo autónomo (todo automático salvo «revisar» y quien pide no ser contactado), botón «Parar agentes» en la barra superior para todo el equipo (lo programado vuelve a «Por aprobar»), 5 minutos para deshacer cada envío, horario de envío, parada automática si Google rechaza 3 envíos seguidos, respeto del límite diario de Google por cuenta, y cola con capacidad limitada (variables `AGENT_WORKERS` y `AGENT_WORKERS_PER_AGENCY`, por defecto 10 y 3). Sin tope diario propio, por decisión del fundador. Redis no hace falta todavía: la cola en Postgres con SKIP LOCKED basta hasta miles de trabajos por minuto.
- **Hecho (8):** confirmación y recordatorio de visita al interesado (el día antes, o 2 h antes si es muy pronto) desde el correo de la agencia, con enlace para cambiar la hora o cancelar, que libera el hueco y devuelve la oportunidad a «contactado». Las propuestas de los agentes salen en Vista general › Pendiente de tu aprobación.
- **Hecho (9):** documentación, anuncios y seguimiento se configuran desde Agentes (`/panel/agentes/[kind]`), con instrucciones en texto, «lo que ha entendido», autonomía por acción, ensayo, versiones y límites fijos.
  - Documentación: recuerda al propietario y al administrador lo que falta, solo a quien ya tiene enlace de subida; cada N días y como mucho M veces (por defecto 3 y 3).
  - Anuncios: aplica el estilo de la agencia a cada anuncio; con «Solo, cuando hay fotos» lo prepara sin pedirlo (informe listo, ≥ 3 fotos, máx. 5 al día). Publicar siempre es de una persona.
  - Seguimiento: pregunta tras la visita (24 h) y retoma a quien no responde (5 días, máx. 2). Nunca a quien pidió no ser contactado.
  - Trabajan cada mañana con el cron diario (un trabajo por agencia en la cola) y envían con el mismo circuito: «Por aprobar», plazo para deshacer, horario de envío y «Parar agentes».
  - La cola también se procesa al usar el panel (como mucho una vez por minuto). **Límite conocido:** sin tráfico en el panel ni avisos de Gmail, un envío programado puede esperar al cron del día siguiente. Vercel está en el plan gratuito (Hobby, confirmado por Michel el 2026-12-06): los crons solo pueden ser diarios, así que se queda así. Si se pasa a Pro, añadir un cron cada 5-15 min a `/api/cron/trabajos`.
- **Siguiente:** captación de propietarios; Outlook / Microsoft 365; enviar el expediente al propietario.
- **Para activarlo en producción (lo tiene que hacer el fundador; los secretos nunca en el chat):**
  1. Google Cloud Console: crear un proyecto y activar la **Gmail API**.
  2. «Pantalla de consentimiento OAuth»: tipo **Externa**, modo **Prueba**, y añadir como usuarios de prueba los correos de la agencia piloto (hasta 100).
  3. «Credenciales» → ID de cliente OAuth «Aplicación web» con la URI de redirección `https://urbalens-pied.vercel.app/api/conexiones/google/callback` (cambiarla cuando haya dominio propio).
  4. Vercel → Environment Variables (Production): `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` y `CONNECTIONS_KEY` (generada con `openssl rand -base64 32`).
  5. Volver a desplegar y conectar el correo en Ajustes › Correo de la agencia.
  6. Opcional, avisos al instante: tema de Pub/Sub con permiso de publicación para `gmail-api-push@system.gserviceaccount.com`, suscripción push a `/api/conexiones/google/push?token=…` y variables `GOOGLE_PUBSUB_TOPIC` y `PUBSUB_TOKEN`. Sin esto, los correos se leen al conectar y una vez al día.
  7. En modo prueba Google pide volver a autorizar cada 7 días; para abrirlo a todas las agencias hace falta dominio y la verificación de Google (auditoría de seguridad anual para leer correo).

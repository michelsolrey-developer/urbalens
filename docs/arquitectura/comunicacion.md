# Comunicación triangular: gestor, proveedor y cliente

Diseño del flujo que lleva una incidencia de principio a fin entre tres partes: el equipo de la agencia o gestora
(**gestor**), quien vive o es dueño del inmueble (**cliente**: inquilino, propietario o residente) y quien hace el
trabajo (**proveedor**). Fecha del diseño: 2026-12-18.

## Principios

1. **Las partes no hablan entre sí: el sistema media.** El cliente y el proveedor nunca se escriben directamente.
   Cada uno tiene su propio carril con el gestor, y lo que necesitan coordinar (citas, acceso, confirmación) se hace
   con acciones estructuradas, no con chat libre entre ellos. Así el gestor controla lo que se dice, se protegen los
   datos personales y todo queda registrado.
2. **Mínimo de datos personales.** El proveedor ve la dirección, la descripción y la franja; el teléfono del
   inquilino solo si el gestor lo comparte de forma explícita (`share_contact`).
3. **El canal es un detalle.** Cada parte recibe por el canal que tenga (WhatsApp, correo o enlace web) y responde
   por el mismo. El modelo no cambia según el canal: todo es un `agency_message` en un carril.
4. **Siempre hay un enlace.** Cualquier parte puede actuar desde un enlace personal sin cuenta. WhatsApp y correo
   son avisos y atajos; el enlace funciona aunque no haya ninguno conectado.
5. **Una persona decide lo que importa.** Los presupuestos por encima del umbral de la agencia piden el visto bueno
   del propietario. La IA prepara; enviar en nombre de la agencia sigue la autonomía que fije la agencia.
6. **Nada se pierde, nada se duplica.** Los envíos salen por una cola duradera con reintentos (`agent_jobs`) y los
   eventos entrantes se guardan antes de procesarse, con clave única por proveedor de canal (idempotencia).

## Modelo de datos

| Tabla | Qué es |
|---|---|
| `agency_suppliers` | Proveedores de la agencia: oficios, zonas, contacto y canal preferido, valoración. |
| `agency_threads` | Una conversación (caso): normalmente ligada a una incidencia y a un inmueble. |
| `agency_thread_participants` | Quién participa y por qué canal le llega. Cada uno con su enlace (se guarda solo el hash del token), caducidad y ventana de WhatsApp. |
| `agency_messages` | Cada mensaje, con su **carril** (`lane_participant_id`; vacío = nota interna del equipo), dirección, autor, canal y estado de entrega. |
| `agency_work_orders` | La orden de trabajo de un proveedor para una incidencia, con su máquina de estados, franjas propuestas, presupuesto, cita y cierre con fotos. |
| `channel_events` | Eventos crudos de los canales (WhatsApp, correo) antes de procesarlos. Clave única `(channel, provider_event_id)`. |

Visibilidad: el equipo ve todos los carriles. Un participante externo solo ve los mensajes de su carril que no son
internos. La regla vive en `messaging-core.ts` (`visibleTo`) y tiene pruebas.

## Orden de trabajo: estados

```
borrador → enviada → aceptada → presupuestada → aprobada → programada → hecha → verificada
                  ↘ rechazada        ↘ (sin presupuesto) → programada      ↘ no resuelto → programada
cualquiera sin cerrar → cancelada (gestor)
```

- **Proveedor:** acepta o rechaza, propone hasta tres franjas, envía presupuesto, marca hecha con fotos.
- **Cliente:** elige una de las franjas, confirma que está resuelto o dice que no.
- **Gestor:** envía, aprueba el presupuesto, fija la cita, verifica o cancela.
- Presupuesto por encima del umbral: no se puede aprobar sin el visto bueno del propietario, salvo urgencia
  justificada por el gestor (queda registrado).

Las transiciones válidas y quién puede hacerlas están en `workorder-core.ts` (pura y probada). El servidor rechaza
cualquier otra.

## Canales

Interfaz común en `src/lib/messaging/channels/`:

- **Enlace** (siempre): el mensaje se ve en el portal del participante. Si tiene correo o teléfono, se le avisa como
  mucho una vez cada 10 minutos.
- **Correo:** desde el Gmail conectado de la agencia y, si no hay, desde Resend. El asunto lleva la referencia del
  caso para devolver la respuesta al hilo.
- **WhatsApp (Cloud API de Meta):** texto libre dentro de la ventana de 24 h desde el último mensaje de la persona;
  fuera de ella, plantilla aprobada con el enlace. El webhook verifica la firma `X-Hub-Signature-256` sobre el cuerpo
  crudo. Inactivo hasta tener `WHATSAPP_*` en Vercel.

Ruta de un mensaje saliente: `agency_messages` (`en_cola`) → trabajo `msg.send` (clave = id del mensaje) →
adaptador del canal → `enviado` + id del proveedor → webhooks de estado → `entregado` / `leido` / `fallido`.

Ruta de un mensaje entrante: webhook → `channel_events` (único) → trabajo `msg.inbound` → se identifica el hilo
(respuesta a un mensaje nuestro → participante activo con ese teléfono o correo → sin hilo: bandeja de entrada sin
asignar) → `agency_messages` (`recibido`) → aviso al equipo.

## Seguridad

- Tokens de enlace de 24 bytes aleatorios; en la base de datos solo su SHA-256. Caducan y se pueden revocar.
- Acciones públicas con límite por IP y por enlace (`rate_hit`).
- Fotos a un almacén privado con enlaces firmados de corta duración; tipo y tamaño comprobados.
- Escrituras solo desde el servidor tras `requireMember` (permiso por rol) y registro de auditoría.
- RLS: los miembros de la agencia leen sus filas; nadie escribe desde el cliente.
- Secretos solo en variables de entorno de Vercel.

## Escala

- Índices por `(agency_id, …)` y por hilo y fecha; paginación por cursor en la bandeja.
- Envíos y procesado en la cola con concurrencia por agencia; manejadores idempotentes.
- **Reloj de cada minuto (2026-12-19).** Lo programado (pasos del Gestor IA, mensajes con rato para deshacer,
  envíos de los agentes y trabajos de la cola) sale a su hora aunque nadie abra el panel. `pg_cron` en Supabase
  comprueba cada minuto `cron_work_due()` y, solo si hay algo, llama a `/api/cron/cola` con `pg_net`. La clave
  (`cron_tick_key`) se genera dentro de la base de datos, vive cifrada en el Vault y la ruta la comprueba allí
  (`cron_tick_ok`). Las lecturas (bandeja, caso, portal) ya no escriben. Respaldo: la tarea diaria de Vercel.
- **Resumen de caso (2026-12-19).** Cada caso guarda su último mensaje, cuántos esperan aprobación o fallaron, el
  estado de la orden y si hay un paso del Gestor IA por confirmar. Lo mantienen triggers (`thread_summary_*`) al
  escribir, así que la bandeja es una consulta con índice en vez de leer 1.000 mensajes y órdenes por carga.
- **Avisos en directo (2026-12-19).** La bandeja, el caso y la vista general se actualizan solos. Triggers en casos,
  informes, archivos y propuestas de agentes emiten con `realtime.send` un aviso sin contenido (`{tipo, id}`) al canal
  privado `agencia:<agency_id>`; una política en `realtime.messages` deja escucharlo solo a miembros de la agencia.
  El panel (`LiveRefresh`) agrupa los avisos (uno cada 1,5 s como mucho), no hace nada con la pestaña oculta y pide
  la página al servidor, que aplica permisos como siempre. Sustituye al sondeo de 6 s de la vista general.
  Los portales sin cuenta no lo usan (fase 2).
- **Eventos externos idempotentes (2026-12-19).** Todo lo que llega de fuera entra por `receiveEvent`
  (`src/lib/channels/inbound.ts`): se guarda primero en `channel_events` (único por canal + id del proveedor), se
  responde al momento y se procesa en la cola (`canal.evento`, con reintentos), marcando `processed_at` o `error`.
  Un reenvío del proveedor no hace nada. Hoy lo usan los avisos de Gmail (id del mensaje de Pub/Sub); en la fase 3,
  el webhook de WhatsApp entrará por el mismo sitio y además comprobará la firma de Meta. Los eventos procesados
  se borran a los 30 días en la tarea diaria.
- **Modelo por tarea (2026-12-19).** Lo corto y repetido (Gestor IA) va con el modelo rápido (`ANTHROPIC_FAST_MODEL`,
  Haiku) y caché de instrucciones; si lo rechaza, se repite con el completo (`ANTHROPIC_MODEL`).
- Un número de WhatsApp de Urbalens al principio (mensajes firmados con el nombre de la agencia); cada agencia con
  su propio número más adelante (alta integrada de Meta), sin cambiar el modelo.

## Autonomía de la IA (decidido el 2026-12-18)

La IA actúa sola y solo pregunta cuando duda. Pero no decide ella cuánto riesgo hay: un porcentaje de seguridad que da el propio modelo no está calibrado.

1. **Riesgo por acción, en datos.** Cada acción (de los agentes, del Gestor IA y del Asistente) tiene un nivel: bajo (se hace sola), medio (sola si la regla lo permite) o alto (siempre la aprueba una persona, salvo que la agencia lo cambie). Urbalens trae niveles por defecto.
2. **La agencia manda.** En Ajustes, cada agencia puede subir o bajar el nivel de cada acción y decidir qué hace en automático cada agente que despliegue, con límites de importe, horario, inmueble o persona.
3. **Suelo fijo de Urbalens.** Hay acciones que ninguna agencia puede pasar a automático: borrar datos, dar información legal sin revisión (Urbalens nunca asesora), sacar datos personales hacia fuera y gastar por encima del umbral de la agencia.
4. **Duda con motivos, no con números.** La IA marca motivos concretos («falta el inmueble», «mensajes contradictorios», «sin plantilla», «tono tenso»). Si marca alguno, el caso va a «Te necesita» con el motivo a la vista.
5. **La autonomía se gana.** Por tipo de acción se mide cuántas propuestas aprueba la agencia sin cambiar nada. Con un 98 % o más en los últimos 50 casos, Urbalens propone pasarla a automático; si luego empieza a corregir, vuelve a propuesta.
6. **Todo queda registrado.** El margen para deshacer lo automático depende del riesgo (decisión de Michel, 2026-12-19): riesgo bajo, al momento; medio, 2 minutos; alto, 5 minutos (`UNDO_BY_RISK` en `decision-core.ts`).

### El Gestor IA mueve las órdenes de trabajo (2026-12-19)

Lee lo que escribe cada parte y, si encaja con un paso de la orden, lo deja en la orden (`ai_pending`) y lo aplica según las reglas:

| Quién | Qué dice | Paso | Regla |
|---|---|---|---|
| Inquilino | «ya funciona» | hecho y cerrado | Cerrar cuando el inquilino confirma (bajo) |
| Inquilino | «sigue igual» | no está resuelto | Reabrir (medio) |
| Inquilino / proveedor | «el martes por la tarde», «el lunes a las 10» | fijar la cita | Proponer o fijar una cita (medio) |
| Proveedor | acepto · 380 € · terminado · no puedo | aceptar · presupuesto · hecho · rechazar | Anotar lo que dice el proveedor (bajo) |
| Propietario | sí / no al presupuesto que espera | aprobar / anotar el no | Anotar el sí o el no del propietario (medio) |

- Patrones primero. Claude solo da una pista para el texto libre, y la pista se comprueba contra el propio texto: el importe tiene que estar escrito igual y la fecha coincidir. Lo que viene de la pista siempre queda como propuesta.
- Fechas: ante cualquier duda no hay paso (dos días u horas distintas, una negación, «a las 7» sin mañana o tarde, un día que no cuadra con la fecha). Una cita fija tiene que ser futura (al menos dentro de una hora), en los próximos 60 días y entre las 7:00 y las 21:00. Con franjas del proveedor, el inquilino elige una de ellas; sin franjas, su fecha queda para confirmar. La respuesta confirma siempre la fecha completa («lunes 21 de diciembre a las 10:00»).
- Todo pasa por `advanceOrder` (como el panel), con el actor «Gestor IA» en el registro. Si una persona mueve la orden a mano, el paso pendiente se anula.
- En el caso, la caja «Trabajo» muestra el paso: cuenta atrás con «Deshacer», o «Confirmar» y «Descartar». El agente tiene `revisar_paso_orden`.

## Por fases

1. Modelo, máquina de estados, proveedores, bandeja y órdenes de trabajo en el panel.
2. Portal del proveedor y portal del cliente por enlace (sin cuenta).
3. Canales: avisos por correo, WhatsApp Cloud API con webhook firmado, respuestas por correo al hilo.
4. IA: clasificar lo que entra, proponer proveedor, redactar respuestas, con la autonomía de cada agencia.

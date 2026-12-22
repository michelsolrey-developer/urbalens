# Hoja de ruta · gestoras y carteras grandes

Decidido el 2026-12-20. Urbalens va también a por gestoras y carteras de cientos o miles de unidades, además de las agencias de 2 a 20 personas.

**Restricción:** por ahora no se paga Vercel, Microsoft ni Supabase. Todo lo de esta hoja se hace con los planes gratuitos; lo que exige pagar queda en la fase D.

Cada paso sigue el método de siempre: propuesta paso a paso, antes y después, código, pruebas en los cuatro frentes (diseño, seguridad, usabilidad y depuración), commit y despliegue. Toda acción nueva tiene su herramienta en el agente (`src/lib/agency/agent-coverage.ts`).

## Cómo se cubre cada límite sin pagar

| Límite del plan gratuito | Cómo se resuelve |
|---|---|
| Vercel Hobby: crons solo diarios | Ya resuelto: el reloj de cada minuto corre en Supabase (`pg_cron` + `pg_net`, migración `20261219220000_reloj_cada_minuto.sql`). |
| Vercel Hobby: uso no comercial según sus condiciones | Riesgo conocido. Se pasa a Pro al firmar el primer cliente de pago. |
| Supabase gratuito: sin restauración a un momento dado | Copia diaria de la base de datos con GitHub Actions (`pg_dump` cifrado como artefacto privado, 7 días). |
| Supabase gratuito: 500 MB de base de datos, 1 GB de archivos y 50 MB por archivo | Paginar y no duplicar datos; documentos grandes enlazados desde el sistema del cliente, sin copiarlos. |
| Supabase gratuito: SSO SAML solo en Pro | Inicio de sesión con Microsoft (OIDC, proveedor «Azure» de Supabase Auth), que es gratuito. |
| Microsoft: Outlook y M365 | Microsoft Graph con un registro de aplicación en Entra ID, que es gratuito (lo crea Michel). |
| WhatsApp | API Cloud de Meta: las conversaciones que abre el cliente son gratuitas; las plantillas iniciadas por la empresa se pagan por mensaje y van en la fase D. |
| Firma electrónica | Firma simple propia: código por correo, registro de evidencias y PDF sellado con su huella. DocuSign o Signaturit, en la fase D. |
| Banco | Sin pasarela de pago: se genera el fichero SEPA (pain.008) que la gestora sube a su banco y se importa el extracto (Norma 43 o CAMT.053) para conciliar. |

## Fase A · lo que hace falta para un piloto

1. **Edificios y unidades.** Un edificio agrupa viviendas, locales, oficinas, plazas de garaje y trasteros, con datos comunes (dirección, referencia catastral de la finca, administrador e ITE) y datos propios de cada unidad. Se añaden tipos no residenciales y el alquiler por habitaciones. **Hecho (2026-12-21):** vista «Edificios» en Inmuebles (ocupación, renta del mes, ITE), alta de un edificio desde la referencia catastral o la dirección con todas sus unidades del Catastro (las que ya estaban se unen sin duplicarse), ficha del edificio con administrador, ITE y unidades por planta, alquiler por habitaciones (cada una con su contrato y sus cobros), aviso diario de ITE caducada o a 90 días, y todo también desde el agente.
2. **Clientes propietarios.** Una cartera tiene varios clientes (personas o sociedades). Cada inmueble pertenece a uno, y los informes, permisos y liquidaciones se separan por cliente. **Hecho (2026-12-22):** página «Clientes» (persona o sociedad, NIF/CIF validado, contacto, honorarios en % de lo cobrado o fijos por unidad alquilada), ficha con ocupación, renta, incidencias y honorarios del mes y sus unidades agrupadas por edificio, cliente en la ficha del inmueble y del edificio (las unidades lo heredan del edificio y las habitaciones de su piso), un portal y un informe mensual por cliente (cifras y texto por código, sin IA; se revisa y se envía), y todo también desde el agente. Pendiente en otros puntos: permisos por cliente (10), liquidación en PDF (7) y filtro por cliente en Inmuebles (3).
3. **Listas que escalan.** Paginación y búsqueda en el servidor (hoy Inmuebles corta en 500), acciones en bloque y filtros por edificio y cliente.
4. **Importación masiva y sincronización.** Excel o CSV exportado de su software con mapeo de columnas guardado, y API de escritura con webhooks para trabajar encima de Yardi, Prinex o SAP sin reemplazarlos.
5. **Outlook y Microsoft 365.** Lectura y envío por Microsoft Graph, con el mismo circuito que Gmail (por aprobar, deshacer, horario y «Parar agentes»).

## Fase B · el dinero y los informes

6. **Cobros reales.** Remesa SEPA, conciliación con el extracto del banco, impagos con reclamación escalonada (plantillas) y fianzas.
7. **Gastos y liquidaciones.** Gastos y presupuesto por activo, liquidación mensual al propietario en PDF y exportación a contabilidad (a3 o Sage, por fichero).
8. **Informe al propietario o inversor.** Ocupación, morosidad, ingresos menos gastos e incidencias, cada mes y por cliente, con su portal (es la fase 2 de comunicación).
9. **Incidencias 24/7.** El inquilino escribe por correo o WhatsApp a cualquier hora; el agente clasifica, abre la orden de trabajo y avisa al proveedor, con el reloj de cada minuto.

## Fase C · lo que pide una empresa para firmar

10. **Inicio de sesión con Microsoft** y permisos por cliente y por edificio.
11. **Copias diarias** con GitHub Actions y una prueba de restauración documentada.
12. **Dosier de seguridad:** encargo de tratamiento, arquitectura, registro de auditoría, gestión de secretos y resultados de las comprobaciones automáticas.
13. **Pendientes de Michel:** datos legales de la empresa (`src/lib/legal.ts`), revisión de las plantillas de contrato por un abogado y autorización del Notariado.

## Fase E · el día a día del inquilino (lo que hace EliseAI, en básico)

Analizado el 2026-12-20 leyendo eliseai.com entera (producto, sectores, casos de cliente y prensa).

**Quiénes son.** Nueva York, desde 2017. Dicen estar en 1 de cada 5 pisos de alquiler de EE. UU., con más de 1.000 gestoras, 200 M$ de ingresos anuales y 350 M$ captados en septiembre de 2026 (valoración de 4.000 M$, a16z y Bessemer). Atienden en 51 idiomas por escrito y 7 por voz, por SMS, correo, chat web y teléfono. Los asesores y el «manual de centralización» van incluidos en el precio.

**Su tesis.** Un agente único (Apollo) que puede hacer todo lo que hace la plataforma, hereda exactamente los permisos de quien lo usa y recibe objetivos, no tareas. Debajo, un CRM pensado para equipos centralizados que llevan muchos edificios a la vez. Venden resultados medibles: más cobro, más renovación, menos plantilla.

**Cifras de sus clientes.** WinnCompanies: cobro del 74,1 % al 85,4 % y 47,1 M$ cobrados por la IA. GoldOller: 2,4 M$ de deudas de más de 30 días recuperados y +4 % de ocupación. S2: el triaje fuera de horario resuelve casi el 45 % de las llamadas sin desplazar a nadie. Avenue5: la IA lleva toda la parte alta del embudo en 50.000 pisos.

| EliseAI | Qué hace exactamente | Ya hay en Urbalens | Versión básica sin pagar |
|---|---|---|---|
| Apollo | Un chat que ejecuta cualquier acción con los permisos de quien lo usa; habilidades, rutinas, historial y conversaciones compartibles; «el fin de los paneles» para directivos | Gestor IA con autonomía, Deshacer, Tomar el control y paridad de herramientas | Rutinas guardadas que el reloj de cada minuto lanza, historial y preguntas sobre la cartera entera |
| EliseCRM | Ficha única del interesado, calendario central, reparto de tareas por tema a equipos, campañas, envíos masivos, análisis del tono, conocimiento que aprende | Contactos, oportunidades, bandeja a cuatro bandas | Reparto por tema a equipos, envíos a un segmento con plantilla y una base de conocimiento por inmueble |
| Prospect Management | Responde el 90 % de conversaciones; modos por edificio (preguntas, criterios de filtro, puntos fuertes); decide si toca visita o solicitud; una conversación por persona aunque mire varios edificios | Agente de cualificación y seguimiento | Modo por inmueble, ofrecer otros inmuebles que encajan, chat en la ficha pública y tiempo de respuesta medido |
| Tour Intelligence | Graba la visita con consentimiento, transcribe, rellena la ficha (fecha de entrada, presupuesto, mascotas), redacta el seguimiento, puntúa con una rúbrica y clasifica a los agentes | Visitas con enlace y recordatorios | El agente dicta sus notas al salir (voz a texto en el navegador), la IA rellena la ficha y redacta el seguimiento; conversión de visita a contrato por agente |
| AI-Guided Tours | Visita sin agente a cualquier hora con cerradura conectada, mapa interactivo y verificación de identidad; el 37 % de estas visitas es fuera de horario | — | Reserva con identidad verificada, código temporal de la caja de llaves puesto a mano y recorrido guiado con fotos |
| Fee Transparency | Todos los gastos se configuran una vez y salen en conversaciones, presupuestos, solicitudes y web, con reglas por estado y guía en PDF | — | Coste total de entrar a vivir, calculado por reglas con su artículo de ley, en la ficha, el chat y el informe |
| Maintenance | Entiende el aviso, crea y clasifica la orden, enruta emergencias fuera de horario, guía al inquilino en arreglos menores; mantenimiento preventivo, inventario de equipos, puesta a punto entre inquilinos | Incidencias, proveedores, órdenes que mueve el Gestor IA | Aviso por enlace con fotos, urgencia por reglas, pasos de autoayuda por tipo, calendario de revisiones obligatorias y lista de puesta a punto |
| Maintenance Suite | App para técnicos: asignación por habilidad y disponibilidad, fichaje por ubicación, fotos, historial, chat, inglés y español | — | Enlace móvil del proveedor: aceptar, cita, fotos de antes y después, cerrar (fase 2 de comunicación) |
| Delinquency | Avisa del saldo, explica cargos, planes de pago con recordatorios, avisa a avalistas, promesas de pago como tarea, recobro a antiguos inquilinos | Cobros del alquiler | Escalera de recordatorios, promesa de pago, plan de pagos, aviso al avalista y borrador de requerimiento que firma una persona |
| Renewals | Contactos a 90, 60 y 30 días, probabilidad de renovar, retener a quien avisa que se va, portal de renovación en un clic, llamadas salientes | Actualización por IPC | Calendario de plazos legales, riesgo de salida por reglas, propuesta para retener, aceptar la renovación con un enlace |
| Voice | Atiende llamadas 24/7, reserva visitas, crea la ficha, hace llamadas salientes | — | Notas de voz transcritas (fase 3); el teléfono, en la fase D |
| Sectores | Estudiantes (precio por cama, curso, avalistas), vivienda asequible (ayudas, documentos antes de la visita), unifamiliar disperso | Solo vivienda general | Habitaciones y curso (con el punto 1) y requisitos de vivienda protegida como reglas |

Orden propuesto (primero lo que más dinero mueve para la gestora y menos cuesta construir):

14. **Coste total de entrar a vivir.** Renta, fianza, garantía adicional, honorarios y suministros, con quién paga cada cosa y su artículo de ley. En la ficha pública, en el chat y en el informe.
15. **Impagos.** Recordatorio los días 1, 5 y 10, promesa de pago con su tarea, plan de pagos, aviso al avalista y al propietario el día 30, y borrador de requerimiento que firma una persona. Todo queda en el registro. **Hecho (2026-12-20):** escalera ajustable por agencia, recordatorio de cada cuota del plan, lectura de la promesa en la respuesta del inquilino (reglas primero, IA solo si hace falta) y métricas de 90 días; todo también desde el agente.
16. **Aviso de incidencias del inquilino.** Enlace propio por contrato, fotos, urgencia por reglas (agua, gas, luz, cerradura) y pasos de autoayuda por tipo antes de mandar a nadie. Une con el punto 9.
17. **Portal móvil del proveedor.** Fase 2 de comunicación triangular: la orden, la cita, las fotos y el cierre, sin instalar nada.
18. **Renovaciones.** Alertas por plazos legales según la fecha y el tipo de contrato, riesgo de salida (retrasos, incidencias abiertas, subida prevista), propuesta para retener a quien avisa que se va y aceptación con un enlace.
19. **Notas de la visita.** El agente dicta al salir, la IA rellena la ficha del interesado y redacta el seguimiento; conversión de visita a contrato por agente y por inmueble.
20. **Modo por inmueble y otros inmuebles que encajan.** Preguntas de descubrimiento, criterios de filtro y puntos fuertes por inmueble; si no encaja, ofrecer otro de la cartera.
21. **Rutinas del Gestor IA.** Peticiones guardadas que se repiten («cada lunes, impagos de más de 10 días») y preguntas sobre toda la cartera.
22. **Mantenimiento preventivo y puesta a punto.** Calendario de revisiones obligatorias (caldera, gas, ascensor, inspección del edificio) y lista de tareas entre un inquilino y el siguiente.
23. **Visita autónoma.** Reserva con identidad verificada, código temporal puesto a mano y recorrido guiado con fotos. Cerraduras conectadas, más adelante.
24. **Chat 24/7 en la ficha pública y envíos a segmentos.** El agente de cualificación contesta en la web de la agencia, mide el tiempo de respuesta y la agencia manda avisos a grupos con plantilla.
25. **Estudiantes y vivienda protegida.** Habitaciones y curso académico (con el punto 1) y requisitos de vivienda protegida como reglas.

## Fase D · cuando haya un cliente de pago

- Vercel Pro y Supabase Pro: restauración a un momento dado, archivos grandes y protección de contraseñas filtradas.
- SSO SAML, DocuSign o Signaturit, plantillas de WhatsApp de pago, Verifactu con certificado propio y prueba de intrusión externa.
- Línea de teléfono con voz (Twilio o similar) y cerraduras conectadas para la visita autónoma.
- Oficinas, locales y alquiler vacacional como líneas propias: ahí Kelo ya tiene clientes, ronda e integraciones.

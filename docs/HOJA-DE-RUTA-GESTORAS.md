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

1. **Edificios y unidades.** Un edificio agrupa viviendas, locales, oficinas, plazas de garaje y trasteros, con datos comunes (dirección, referencia catastral de la finca, administrador e ITE) y datos propios de cada unidad. Se añaden tipos no residenciales y el alquiler por habitaciones.
2. **Clientes propietarios.** Una cartera tiene varios clientes (personas o sociedades). Cada inmueble pertenece a uno, y los informes, permisos y liquidaciones se separan por cliente.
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

Analizado el 2026-12-20. EliseAI automatiza en EE. UU. todo el ciclo del inquilino: el interesado, la visita, el mantenimiento, el cobro y la renovación, con un agente único (Apollo) y voz. Para cada pieza, lo que ya hay en Urbalens y la versión básica sin pagar. Las reglas van en código; la IA solo lee texto libre y redacta.

| EliseAI | Ya hay en Urbalens | Versión básica |
|---|---|---|
| Apollo (un agente para todo) | Gestor IA con autonomía, Deshacer y Tomar el control | Mantener la paridad de herramientas en cada pieza nueva |
| EliseCRM | Contactos, oportunidades, bandeja a cuatro bandas | Línea de vida única por persona con todos los canales |
| Prospect Management | Agente de cualificación y seguimiento | Chat 24/7 en la ficha pública y tiempo de respuesta medido |
| Tour Intelligence | Visitas con enlace y recordatorios | Encuesta tras la visita y embudo de visita a contrato por inmueble |
| AI-Guided Tours | — | Visita autónoma: reserva, verificación, código de la caja de llaves y guía en el móvil |
| Fee Transparency | — | Coste total de entrar a vivir, calculado por reglas con su fuente legal |
| Maintenance | Incidencias, proveedores y órdenes de trabajo | Aviso del inquilino por enlace con fotos y triaje por reglas |
| Maintenance Suite | Órdenes que mueve el Gestor IA | Enlace móvil del proveedor: aceptar, fotos de antes y después, cerrar |
| Delinquency | Cobros del alquiler | Escalera de recordatorios y plan de pagos |
| Renewals | Actualización por IPC | Calendario de plazos legales, riesgo de salida por reglas y borrador de oferta |
| Voice | — | Notas de voz transcritas (fase 3 de comunicación); el teléfono va a la fase D |
| Integrations | Importación CSV y XML | Igual que el punto 4 (API de escritura y webhooks) |

14. **Coste total de entrar a vivir.** Renta, fianza, garantía adicional, honorarios y suministros en una tabla, con quién paga cada cosa y su artículo de ley. Sale en la ficha pública y en el informe.
15. **Aviso de incidencias del inquilino.** Enlace propio por contrato, fotos, preguntas guiadas y urgencia por reglas (agua, gas, luz, cerradura). Une con el punto 9.
16. **Portal móvil del proveedor.** Es la fase 2 de comunicación triangular: la orden, la cita, las fotos y el cierre, sin instalar nada.
17. **Impagos.** Recordatorio el día 1, 5 y 10, propuesta de plan de pagos y aviso al propietario el día 30. Cada paso queda en el registro; nada de requerimientos legales automáticos.
18. **Renovaciones.** Alertas a 120, 90 y 60 días según la fecha y el tipo de contrato, riesgo de salida (retrasos de pago, incidencias abiertas, subida prevista) y borrador de oferta que la persona confirma.
19. **Después de la visita.** Encuesta corta al interesado, notas del agente y conversión de visita a contrato por inmueble y por agente.
20. **Visita autónoma.** Reserva con identidad verificada, código temporal que la agencia pone a mano en su caja de llaves y recorrido guiado con las fotos del inmueble. Cerraduras conectadas, más adelante.
21. **Chat 24/7 en la ficha pública.** El agente de cualificación contesta en la web de la agencia y mide el tiempo de respuesta (la versión propia del «mystery shopping»).
22. **Vivienda de estudiantes y social.** Habitaciones y curso académico (con el punto 1) y requisitos de vivienda protegida como reglas.

## Fase D · cuando haya un cliente de pago

- Vercel Pro y Supabase Pro: restauración a un momento dado, archivos grandes y protección de contraseñas filtradas.
- SSO SAML, DocuSign o Signaturit, plantillas de WhatsApp de pago, Verifactu con certificado propio y prueba de intrusión externa.
- Línea de teléfono con voz (Twilio o similar) y cerraduras conectadas para la visita autónoma.
- Oficinas, locales y alquiler vacacional como líneas propias: ahí Kelo ya tiene clientes, ronda e integraciones.

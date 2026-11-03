# Urbalens

Conoce dónde vas a vivir y encuentra tu lugar ideal. Información pública de barrios, edificios y pisos de Barcelona, ordenada y explicada, con la fuente de cada dato.

**Stack:** Next.js 16 (App Router) en Vercel · Supabase (Postgres + PostGIS, Auth, RLS) · Anthropic (lector de documentos).

## Rutas

| Ruta | Qué es |
|---|---|
| `/` | Portada y buscador: dirección o referencia catastral → informe |
| `/informe/[id]` | Informe: edificio, coste, alrededor, documentos, terreno, entorno, mercado, historia, consultas oficiales |
| `/explorar` | Encuentra tu zona según prioridades y presupuesto |
| `/alquiler` | ¿Es legal este alquiler? (zona tensionada, temporada, gran tenedor) |
| `/fuentes` | Estado de cada fuente: última carga, registros y errores |
| `/login` · `/agencias` | Enlace mágico · canal B2B |
| `POST /api/reports` | Genera y guarda un informe |
| `POST /api/reports/[id]/actas` | Lector de actas (requiere sesión) |
| `POST /api/reports/[id]/documents` | Lector de ITE, nota simple, IBI, deudas, cédula y certificado energético (requiere sesión) |
| `GET /api/cron/ingest?group=…` | Ingestas programadas (Vercel Cron, `Bearer CRON_SECRET`); `?only=id1,id2` lanza fuentes concretas |

## Plataforma para agencias (`/panel`)

Add-on del CRM, no un CRM: la agencia sigue en su CRM y Urbalens mantiene la información verificada de cada inmueble.

| Ruta | Qué es |
|---|---|
| `/panel/alta` | Alta de la agencia: nombre, color, logotipo y contacto |
| `/panel` | Cartera: indicadores, filtros y la alerta más urgente de cada inmueble |
| `/panel/asistente` | Asistente: el agente escribe la dirección, valida la referencia catastral de la vivienda y pregunta lo que quiera; responde solo con los datos del informe y su fuente |
| `/panel/contactos` · `/panel/contactos/[id]` | CRM propio: contactos sin duplicados (email/teléfono), papel, base legal, actividad, exportación y supresión (RGPD) |
| `/panel/leads` | Oportunidades por estado (nuevo → ganado/perdido): compradores, inquilinos y captación |
| `/panel/inmuebles/[id]/contratos/[cid]` | Contratos de alquiler y arras: datos, comprobaciones bloqueantes, redacción por el agente de IA, revisión, validación registrada y PDF |
| `/panel/inmuebles/nuevo` · `/panel/importar` | Alta manual o importación del CSV del CRM (cabeceras en castellano, catalán o inglés) |
| `/panel/inmuebles/[id]` | Expediente: alertas, documentos requeridos y caducidades, lector de documentos, informe y enlaces con marca |
| `/panel/equipo` · `/panel/unirse/[token]` | Invitaciones por enlace y roles (propietario, administrador, agente) |
| `/panel/ajustes` | Marca y claves de API |
| `/r/[token]` | Informe compartido con la marca de la agencia y el comentario firmado del agente; los datos no son editables |
| `/api/v1/leads` | `POST` oportunidad desde la web, un portal o una campaña (crea el contacto sin duplicar y la oportunidad) |
| `/api/v1/contacts` | `POST` alta o actualización de contactos desde el CRM (por `external_ref`, email o teléfono) |
| `/api/v1/assets` | API del CRM: `POST` alta/actualización por `external_ref` (1–100), `GET` cartera; `/api/v1/assets/{ref}`: `GET` estado y alertas, `DELETE` baja |

Caducidades (`src/lib/agency/alerts.ts`): certificado energético 10 años (5 si G), cédula 15, ITE 10; nota simple y certificado de deudas se recomiendan de menos de 90 y 30 días. Los informes se generan en cola (`/api/panel/process`, y en segundo plano tras cada llamada a la API).

## Fuentes conectadas

Formatos y nombres verificados contra los servicios reales el 3/11/2026 desde Vercel (cdg1). Los tests usan esas respuestas.

**En vivo, en cada informe** (`src/lib/sources/`, con caché en `source_cache`):

| Fuente | Qué aporta | Módulo |
|---|---|---|
| Catastro OVC | Inmueble, plantas, puertas, superficie, año, coordenadas | `catastro.ts` |
| Catastro INSPIRE (WFS) | Plantas sobre y bajo rasante, uso y superficie del edificio | `catastro-inspire.ts` |
| ICAEN · certificados energéticos (SODA `j6ii-t3w2`) | Letra y consumo del piso y del edificio; código del informe ITE | `cee.ts` |
| Registre de Turisme (SODA `t2h3-cgys`) | Pisos turísticos por referencia catastral (sin datos personales) | `turisme.ts` |
| SNCZI (WMS) | Inundación fluvial T10/T100/T500 y marina T100/T500 | `wms.ts` |
| ICGC (WMS) | Riesgos geológicos (`G6MP_PA`) y ortofotos 1945–hoy | `wms.ts` |
| AMB refundido (WMS) | Calificación urbanística (`QU_Trames`) y expedientes de planeamiento con ficha municipal (`Expedients_Linies`) | `wms.ts` |
| XVPCA (SODA `tasf-thgu`) | NO₂ y PM10 de la estación más cercana, 30 días | `air.ts` |
| Mossos (SODA `qnyt-emjc`) | Hechos penales por área policial (= distrito) | `crime.ts` |
| Incasòl (SODA `qww9-bvhh`) | Alquiler medio de contratos nuevos | `market.ts` |
| Generalitat (SODA `fftm-v9b6`) | Zona de mercado residencial tensionado | `market.ts` |
| ESIOS · PVPC | Precio de la electricidad €/kWh | `pvpc.ts` |
| AEMET (clave `AEMET_API_KEY`) | Normales climatológicas | `aemet.ts` |

**Ingestas programadas** (`src/lib/ingest/`, estado en `source_status` y en `/fuentes`):

| Grupo | Fuentes |
|---|---|
| `diario` | Bicing (GBFS), obras de la Generalitat y el Ajuntament (SODA `ybgg-dgi6`), PLACSP (ATOM), BOE (API sumario), DOGC (SODA `n6hn-rmy7`), ayudas BDNS, obras municipales (`obres`) |
| `semanal-a` | Pisos turísticos, locales en planta baja, renta por barrio |
| `semanal-b` | ZBE (GPKG), densidad de pisos turísticos por manzana (GPKG), ruido por tramo (GPKG), sensores de ruido, equipamientos municipales, estaciones de transporte |
| `semanal-c` | OpenStreetMap (Overpass) y TMB (clave `TMB_APP_ID`/`TMB_APP_KEY`) |

**Solo enlace** (sin acceso abierto automatizable): cédula de habitabilidad, valor de referencia, nota simple, información urbanística de Barcelona, RPUCat, MUC, índice de referencia del alquiler, SERPAVI, Notariado, PRTR, CSN radón, EGMS.

## Puesta en marcha

```bash
cp .env.example .env.local   # rellena las claves
npm install
npm run dev
npm test                     # 52 tests: cálculos, conectores y parsers con respuestas reales
```

Migraciones en `supabase/migrations` (aplicadas al proyecto `urbalens`).

## Pendiente de verificar

- Open Data BCN devolvía 500/502 durante la conexión: las columnas del ruido por tramo, densidad HUT por manzana, equipamientos, transportes, obras, renta y segunda mano se detectan por patrón. La primera ingesta deja las columnas reales en `/fuentes`; revisar y ajustar si alguna queda en 0.
- AEMET: el mapeo de campos de normales se valida al añadir la clave.
- Catálogo de patrimonio del AMB (`Catàleg_Trames`) no devolvió elementos en edificios catalogados conocidos: el informe enlaza a la consulta municipal en lugar de afirmar nada.
- Potencial solar (IGN) y zonas inundables de la ACA: no se localizó un servicio público estable; quedan fuera.
- Precio de segunda mano por barrio (`habitatges-2na-ma`): el último fichero del Ajuntament es de 2014, demasiado antiguo para mostrarlo; no se ingiere.
- Barrios del explorador e índice de alquiler por barrio: siguen siendo ilustrativos.

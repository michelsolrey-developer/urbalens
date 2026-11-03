# Urbalens

Conoce dónde vas a vivir y encuentra tu lugar ideal. Información pública de barrios, edificios y pisos de Barcelona, ordenada y explicada, con la fuente de cada dato.

**Stack:** Next.js 16 (App Router) en Vercel · Supabase (Postgres + PostGIS, Auth, RLS) · Anthropic (lector de actas).

## Qué hace esta versión

| Ruta | Qué es |
|---|---|
| `/` | Portada y buscador: dirección o referencia catastral → informe |
| `/informe/[id]` | Informe: edificio, coste a 10 años, alrededor, lector de actas, terreno |
| `/explorar` | Encuentra tu zona según prioridades y presupuesto |
| `/alquiler` | ¿Es legal este alquiler? (zona tensionada, temporada, gran tenedor) |
| `/login` | Entrada con enlace mágico (Supabase Auth) |
| `/agencias` | Presentación del canal B2B |
| `POST /api/reports` | Genera y guarda un informe |
| `POST /api/reports/[id]/actas` | Extrae obras, derramas y deudas de unas actas (requiere sesión) |
| `GET /api/cron/ingest` | Ingesta semanal de Open Data BCN (Vercel Cron, protegido con `CRON_SECRET`) |

## Cómo se genera un informe

1. **Identificar el inmueble.** Dirección → coordenadas (Nominatim) → parcela catastral (`Consulta_RCCOOR`) → inmuebles de la parcela (`Consulta_DNPRC`) → piso por planta y puerta. Con referencia catastral se va directo.
2. **Edificio.** Pisos turísticos y locales en planta baja (tablas ingeridas de Open Data BCN, consulta espacial con PostGIS), fecha de ITE (Decret 67/2015 + año de Catastro), superficie del anuncio frente a Catastro, uso catastral y catálogo de patrimonio (WMS del AMB).
3. **Riesgos.** Zona inundable (WMS del SNCZI) y sismicidad (NCSE-02).
4. **Alrededor.** Eventos a 500 m de la tabla `urban_events` (planeamiento, licitaciones, licencias).
5. **Coste.** ITP, gastos de compra, IBI al 0,66%, comunidad, energía y derramas, con supuestos explícitos.

Cada fuente que falla queda como «Sin dato»: nunca rompe el informe. Las respuestas de Catastro y del geocodificador se guardan en `source_cache`.

## Puesta en marcha

```bash
cp .env.example .env.local   # rellena las claves
npm install
npm run dev
npm test                     # tests de cálculos y conectores
```

Base de datos: las migraciones están en `supabase/migrations` (ya aplicadas al proyecto `urbalens`). Los barrios de ejemplo están en `supabase/seed/neighborhoods.sql`.

Primera carga de datos de referencia (tras desplegar):

```bash
SITE=https://urbalens.com CRON_SECRET=xxx npm run ingest
```

## Pendiente de verificar antes de producción

- Nombres de capa de los WMS (`src/lib/sources/wms.ts`): confirmar con `GetCapabilities`.
- Columnas de los CSV de Open Data BCN (`src/lib/sources/bcn-opendata.ts`): el mapeo detecta columnas por patrón; revisar el resultado de la primera ingesta.
- Barrios e índice de alquiler: hoy son ilustrativos (`metrics_source = 'ilustrativo'`); sustituir por ruido, pisos turísticos, equipamientos, fianzas del Incasòl e índice oficial.
- Geocodificación: Nominatim sirve para el MVP; para volumen, cambiar a un geocodificador propio o al del ICGC.
- Pagos (Stripe), PDF del informe y plataforma B2B: siguientes iteraciones.

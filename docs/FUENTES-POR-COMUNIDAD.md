# Inventario de fuentes públicas por comunidad autónoma

Fecha: noviembre de 2026. Objetivo: saber qué datos oficiales hay para llevar el informe y el expediente de Urbalens fuera de Barcelona y Cataluña.

**Cómo leerlo**

- ✅ Encontrado: dataset o servicio abierto localizado en un portal oficial.
- ⚠️ Con reservas: existe, pero está desactualizado, es parcial o falta confirmar el formato.
- ❌ No encontrado: no hay publicación abierta localizable. Puede existir un buscador web sin descarga.
- Nada de esto está probado todavía con una petición real desde Urbalens. En esta sesión, la red no llega a datos.gob.es ni a la mayoría de portales autonómicos. Antes de programar cada conector hay que descargarlo y revisar columnas, licencia y frecuencia.

---

## 1. Fuentes estatales (sirven en toda España)

| Fuente | Qué da | Estado | Nota para Urbalens |
|---|---|---|---|
| Catastro (OVC + INSPIRE) | Inmueble, superficie, año, uso y huella del edificio | ✅ Ya integrado | No cubre País Vasco ni Navarra (catastros forales, ver §3). |
| SNCZI (MITECO/IGN) | Zonas inundables | ✅ Ya integrado | En Cataluña las cuencas internas son de la ACA; fuera de Cataluña, el SNCZI cubre más. |
| CSN, radón | Zonas de exposición | ✅ Ya integrado | — |
| Copernicus EGMS | Movimientos del terreno | ✅ Ya integrado | — |
| AEMET OpenData | Clima | ✅ Ya integrado | Hoy está fijada la estación de Barcelona (`0201D`): hay que elegir la más cercana. |
| ESIOS (Red Eléctrica) | PVPC | ✅ Ya integrado | La península, Baleares, Canarias, Ceuta y Melilla tienen precios distintos. |
| Norma NCSE-02 | Peligrosidad sísmica | ⚠️ Fijada a mano para Barcelona | Pasar a la tabla por municipio de la norma. |
| BOE, PLACSP, BDNS | Disposiciones, licitaciones, ayudas | ✅ Ya integrado | Hoy se filtra por Barcelona; filtrar por el municipio del inmueble. |
| Zonas de mercado residencial tensionado (MIVAU/SERPAVI + resolución trimestral en el BOE) | Si el municipio o barrio está tensionado | ✅ | Declaradas en Cataluña, País Vasco, Navarra, Galicia (A Coruña y Santiago) y Asturias (Gijón, Avilés, Llanes, Gozón, Cabrales y algunos barrios). Unos 317 municipios a sept. 2026. |
| Sistema Estatal de Referencia del Precio del Alquiler (MIVAU) | Alquiler por sección censal, distrito, municipio, provincia y CCAA | ⚠️ | Datos anuales de fuente tributaria. Hay mapas oficiales; no está claro que exista descarga masiva (hay peticiones de reutilización abiertas en datos.gob.es). No incluía País Vasco ni Navarra. Sustituto natural de las fianzas del Incasòl fuera de Cataluña. |
| Balance de Criminalidad (Ministerio del Interior) | Infracciones penales por municipio, trimestral | ✅ | Detalle municipal solo para municipios grandes (históricamente, más de 20.000–30.000 habitantes). Sustituye a Mossos fuera de Cataluña. |
| Registro Único de Arrendamientos (RD 1312/2024, desde 1/7/2025) | Número de registro de alquileres de corta duración y turísticos | ❌ Sin datos abiertos | Sirve para validar el número que aporte el propietario, no para consultar la finca. |
| SIU, Sistema de Información Urbana (MIVAU) | Planeamiento, clases de suelo, ámbitos | ⚠️ | Cobertura de 2017: unos 3.900 municipios y el 88 % de la población. No consta un WMS público actual. Útil como respaldo cuando la comunidad no publica planeamiento. |
| Geoportal Edificios Eficientes (MITECO) | Certificados energéticos de todas las CCAA en un visor | ⚠️ Solo visor | No ofrece descarga de los certificados: hay que ir a cada registro autonómico (§2). |

---

## 2. Por comunidad autónoma

Columnas:

- **Catastro**: estatal o foral.
- **CEE**: registro de certificados energéticos en datos abiertos. La referencia catastral es la clave para cruzarlo con la vivienda.
- **VUT**: registro de viviendas de uso turístico en datos abiertos.
- **Fianzas / alquiler**: fianzas en abierto. Si no hay, se usa el índice estatal.
- **Tensionada**: si la comunidad ha declarado zonas tensionadas.
- **Urbanismo**: servicio WMS de planeamiento de la comunidad.
- **Cédula**: si la cédula de habitabilidad se exige para vender o alquilar viviendas usadas.
- **Derecho civil**: propio o común; afecta a los contratos.

| Comunidad | Catastro | CEE abierto | VUT abierto | Fianzas / alquiler | Tensionada | Urbanismo (WMS) | Cédula | Derecho civil |
|---|---|---|---|---|---|---|---|---|
| **Cataluña** (hoy) | Estatal | ✅ ICAEN (con ref. catastral) | ✅ Registre de Turisme | ✅ Incasòl | ✅ 271 municipios | ✅ Generalitat + AMB + Barcelona | Sí | Propio (Código Civil de Cataluña) |
| **Andalucía** | Estatal | ✅ XML por provincia, con ref. catastral | ✅ OpenRTA (CSV/JSON/API) | ❌ → índice estatal | No | ⚠️ Sin WMS confirmado | No (licencia de ocupación) | Común |
| **Aragón** | Estatal | ✅ Por provincia, CC BY | ⚠️ «VUT desde 2016» citado, sin confirmar | ⚠️ Fianzas publicadas, sin detalle municipal | No | ⚠️ Visor SIUa, WMS sin confirmar | No | Propio (Derecho foral aragonés) |
| **Asturias** | Estatal | ⚠️ XLSX anual con incidencias en 2024–25 | ❌ | ❌ → índice estatal | ✅ 5 municipios + barrios | ✅ WMS del registro de planeamiento | Sí | Común |
| **Illes Balears** | Estatal | ✅ XLSX (dic. 2025) | ⚠️ Dataset de Mallorca (catalegdades.caib.cat); otras islas, parcial | ❌ → índice estatal | No | ⚠️ Sin WMS confirmado | Sí | Propio (Compilación balear) |
| **Canarias** | Estatal | ✅ CSV (oct. 2026) | ✅ Vivienda vacacional del RGTC (CSV/XLSX/JSON) | ❌ → índice estatal | No | ⚠️ GRAFCAN, WMS sin confirmar | Sí | Común |
| **Cantabria** | Estatal | ⚠️ CSV hasta mayo 2024 | ❌ | ❌ → índice estatal | No | ⚠️ Sin confirmar | Dudosa (fuentes discrepan) | Común |
| **Castilla-La Mancha** | Estatal | ✅ XLSX/XML, con ref. catastral | ✅ CSV semestral | ❌ → índice estatal | No | ⚠️ Sin confirmar | No | Común |
| **Castilla y León** | Estatal | ✅ CEREN en datos abiertos (enlace exacto por confirmar) | ✅ CSV diario | ❌ → índice estatal | No | ✅ WMS Urbanismo (IDECyL) | No | Común |
| **C. Valenciana** | Estatal | ✅ IVACE (registro desde 2011) | ✅ CSV/JSON/XML semanal, con dirección | ✅ Fianzas por municipio y año | No | ✅ WMS planeamiento (ICV) | Dudosa (fuentes discrepan) | Común (el derecho civil valenciano quedó muy limitado) |
| **Extremadura** | Estatal | ✅ XLS anual | ❌ | ❌ → índice estatal | No | ⚠️ Sin confirmar | Sí | Común (con el Fuero de Baylío en algunos municipios) |
| **Galicia** | Estatal | ✅ CSV/JSON/XML (oct. 2026) | ⚠️ Directorio del REAT mensual; falta confirmar si separa las VUT | ❌ → índice estatal | ✅ A Coruña y Santiago | ⚠️ SIOTUGA, WMS sin confirmar | No | Propio (Derecho civil gallego) |
| **Comunidad de Madrid** | Estatal | ✅ CSV mensual, CC BY | ❌ Regional; ✅ municipal (datos.madrid.es, ciudad de Madrid) | ❌ → índice estatal | No | ✅ GEOIDEM (planeamiento INSPIRE) | No | Común |
| **Región de Murcia** | Estatal | ✅ API JSON (certificados desde 2020) | ⚠️ Solo apartamentos turísticos | ❌ → índice estatal | No | ✅ WMS IDERM (+ INSPIRE) | Sí | Común |
| **Navarra** | **Foral** (WFS INSPIRE) | ✅ CSV/JSON/API con ref. catastral, CC BY | ⚠️ Registro de Turismo (alojamientos); VUT sin separar | ❌ (no estaba en el índice estatal) | ✅ 21 municipios | ⚠️ SIUN, WMS sin confirmar | Sí | Propio (Fuero Nuevo) |
| **País Vasco** | **Foral** ×3 (Bizkaia ✅ WMS/WFS, Gipuzkoa ✅ WFS, Álava ⚠️) | ✅ CSV/XLSX/API por territorio | ✅ Del REATE (datos.gob.es) | ❌ (no estaba en el índice estatal) | ✅ unos 19 municipios y creciendo | ✅ Udalplan | No | Propio (Derecho civil vasco) |
| **La Rioja** | Estatal | ✅ CSV/JSON diario, con ref. catastral | ❌ | ❌ → índice estatal | No | ⚠️ SIU La Rioja (visor) | Sí | Común |
| Ceuta / Melilla | Estatal | ❌ | ❌ | ❌ | No | ❌ | — | Común |

**Cédula de habitabilidad.** La lista más reciente es de la OCU (marzo de 2026): Cataluña, Navarra, Canarias, Extremadura, Baleares, La Rioja, Asturias y Murcia. Las fuentes discrepan sobre la Comunitat Valenciana y Cantabria. Como esto bloquea ventas en el expediente, un abogado tiene que validarlo norma a norma antes de activarlo.

---

## 3. Lo que hay que construir (además de los conectores)

1. **Catastros forales.** Sin ellos no se puede ni localizar la vivienda en el País Vasco ni en Navarra.
   - Navarra: WFS INSPIRE en `inspire.navarra.es`.
   - Gipuzkoa: WFS en `b5m.gipuzkoa.eus`.
   - Bizkaia: WMS/WFS en Open Data Bizkaia.
   - Álava: por localizar.
   - La referencia catastral foral tiene otro formato, así que hay que adaptar el validador, que hoy exige 20 caracteres.
2. **Reglas por comunidad** en `alerts.ts`, `automations.ts` y `contracts/model.ts`:
   - qué documentos exige cada operación (cédula o licencia de ocupación);
   - dónde se deposita la fianza;
   - qué derecho civil se aplica en contratos y arras.
   Es texto legal: necesita revisión jurídica.
3. **Generalizar lo estatal**: estación de AEMET más cercana, NCSE por municipio, BOE por municipio, PVPC por sistema eléctrico y mensajes que hoy piden «Barcelona».

## Estado

**Fase 1 (hecha, noviembre de 2026).**
- Comunidad del inmueble, a partir de la provincia del Catastro o del código postal (`src/lib/region.ts`).
- Geocodificador en toda España cuando la dirección dice el municipio.
- Fuentes de Barcelona y de Cataluña solo donde aplican.
- Estación de AEMET más cercana.
- Sismicidad, inundación, PVPC y zona tensionada según el lugar.
- Cédula y fianza por comunidad en el expediente.
- Contratos bloqueados fuera de Cataluña.
- Aviso de catastro foral.

**Pendiente.**
- Conectores autonómicos: certificados energéticos, viviendas de uso turístico, fianzas y planeamiento.
- Catastros forales.
- Plantillas de contrato por comunidad, con revisión jurídica.
- Representación ante organismos fuera de Cataluña (hoy Represent@).
- Ingestas de BOE y eventos por municipio.
- Criminalidad del Ministerio del Interior.

## 4. Prioridad recomendada

| Orden | Comunidad | Por qué |
|---|---|---|
| 1 | Comunitat Valenciana | La más completa en abierto: CEE, VUT con dirección, fianzas por municipio y WMS de planeamiento. Mercado grande y turístico. |
| 2 | Comunidad de Madrid | Mayor mercado. CEE mensual y planeamiento GEOIDEM. Le faltan las VUT regionales (usar las de la ciudad de Madrid). |
| 3 | Andalucía | CEE con referencia catastral y OpenRTA. Falta urbanismo regional (empezar por Málaga y Sevilla capital). |
| 4 | Baleares y Canarias | Peso del alquiler turístico y CEE disponible. Cédula obligatoria: requiere las reglas por comunidad. |
| 5 | País Vasco y Navarra | Datos abiertos muy buenos y zonas tensionadas, pero antes hay que integrar los catastros forales. |

## Fuentes consultadas

- Zonas tensionadas: [MIVAU · consultar zonas](https://www.mivau.gob.es/vivienda/alquila-bien-es-tu-derecho/serpavi/consultar-zonas-de-mercado-residencial-tensionado), [BOE-A-2026-16532](https://www.boe.es/diario_boe/txt.php?id=BOE-A-2026-16532), [RD 851/2026](https://www.boe.es/diario_boe/txt.php?id=BOE-A-2026-21951)
- Índice de alquiler: [La Moncloa · mapa de precios de referencia](https://www.lamoncloa.gob.es/serviciosdeprensa/notasprensa/vivienda-agenda-urbana/Paginas/2024/mapa-precios-referencia-alquiler-vivienda.aspx), [solicitud de datos en datos.gob.es](https://datos.gob.es/es/solicitud-de-datos/ser-de-precios-de-alquiler-eum2-codigo-ine-periodicidad-historico-diccionario)
- Registro Único de Arrendamientos: [BOE-A-2025-12679](https://www.boe.es/boe/dias/2025/06/23/pdfs/BOE-A-2025-12679.pdf), [CMS](https://cms.law/en/esp/publication/el-registro-unico-de-arrendamientos-y-la-creacion-del-sistema-de-ventanilla-unica-digital-de-arrendamientos)
- Criminalidad: [Portal Estadístico de Criminalidad](https://estadisticasdecriminalidad.ses.mir.es/publico/portalestadistico/dam/jcr:f20103ef-9d99-40fc-b612-c3ee4f4837d0/Balance%20de%20Criminalidad%20Primer%20Trimestre%202021.pdf), [Consejo de Transparencia R-0618-2019](https://www.consejodetransparencia.es/dam/jcr:40b2b3d5-59ff-4626-a21c-6f4bb932bbf0/R-0618-2019.pdf)
- SIU: [Construible 2017](https://www.construible.es/2017/08/04/disponible-sistema-informacion-urbana-siu-2017), [MIVAU · enlaces autonómicos](https://www.mivau.gob.es/urbanismo-y-suelo/sistema-de-informacion-urbana/enlaces-relacionados/comunidades-autonomas)
- Geoportal CEE: [IDEE blog 2023](https://blog-idee.blogspot.com/2023/09/el-miteco-amplia-todas-las-comunidades.html)
- CEE por comunidad: [Madrid](https://datos.comunidad.madrid/dataset/registro_certificados_eficiencia_energetica), [Andalucía](https://www.juntadeandalucia.es/datosabiertos/portal/dataset/registro-de-certificados-energeticos-de-andalucia), [Euskadi](https://opendata.euskadi.eus/catalogo/-/registro-de-certificados-de-eficiencia-energetica-de-euskadi/), [Castilla-La Mancha](https://datosabiertos.castillalamancha.es/dataset/registro-auton%C3%B3mico-de-certificados-de-eficiencia-energ%C3%A9tica-de-edificios-de-castilla-la), [Canarias](https://datos.canarias.es/catalogos/general/dataset/certificados-de-eficiencia-energetica-de-edificios), [Galicia](https://datos.gob.es/en/catalogo/a12002994-registro-de-certificados-de-eficiencia-energetica-de-edificios-de-galicia), [Aragón](https://opendata.aragon.es/datos/catalogo/dataset/registro-de-certificacion-de-eficiencia-energetica-de-edificios-de-aragon), [C. Valenciana](https://datos.gob.es/es/catalogo/a10002983-registro-de-certificados-de-eficiencia-energetica-en-la-comunitat-valenciana), [Castilla y León (Procurador del Común)](https://procuradordelcomun.org/archivos/resoluciones/1_1719396402.pdf), [Navarra](https://datosabiertos.navarra.es/es/dataset/certificaciones-energ-ticas), [Asturias](https://datos.gob.es/en/catalogo/a03002951-eficiencia-energetica-edif-viv), [Murcia](https://datos.gob.es/en/catalogo/a14002961-registro-de-certificaciones-energeticas), [La Rioja](https://web.larioja.org/dato-abierto/datoabierto?n=opd-882), [Cantabria](https://datos.gob.es/en/catalogo/a06002853-registro-de-certificados-de-eficiencia-energetica-de-cantabria), [Extremadura](https://datos.gob.es/es/catalogo/a11002926-registro-de-certificados-de-eficiencia-energetica), [Baleares](https://datos.gob.es/en/catalogo/a04003003-certificados-eficiencia-energetica-edificios-illes-balears)
- VUT por comunidad: [C. Valenciana](https://dadesobertes.gva.es/es/dataset/tur-gestur-vt), [Andalucía · OpenRTA](https://www.juntadeandalucia.es/datosabiertos/portal/dataset/openrta), [Castilla y León](https://datosabiertos.jcyl.es/web/jcyl/set/es/turismo/viviendas-uso-turistico/1284748762495), [Castilla-La Mancha](https://datosabiertos.castillalamancha.es/dataset/apartamentos-tur%C3%ADsticos-y-viviendas-de-uso-tur%C3%ADstico-en-castilla-la-mancha), [Canarias](https://datos.canarias.es/catalogos/general/dataset/establecimientos-extrahoteleros-de-tipologia-vivienda-vacacional-inscritos-en-el-registro), [Euskadi](https://datos.gob.es/es/catalogo/a16003011-viviendas-y-habitaciones-de-vivienda-particular-para-uso-turistico-en-euskadi), [Aragón](https://opendata.aragon.es/datos/catalogo/dataset/apartamentos-turisticos-en-la-comunidad-autonoma-de-aragon), [Navarra](https://datosabiertos.navarra.es/es/dataset/alojamientos-inscritos-en-el-registro-de-turismo-de-navarra), [Galicia · directorio](https://abertos.xunta.gal/catalogo/cultura-ocio-deporte/-/dataset/0022/directorio-empresas-establecementos-turisticos.rdf), [Murcia · apartamentos](https://datosabiertos.regiondemurcia.es/instituto-de-turismo-de-la-region-de-murcia/catalogo/turismo/apartamentos-turisticos), [Madrid ciudad](https://datos.madrid.es/dataset/300694-0-viviendas-turisticas-geoportal/resource/300694-2-viviendas-turisticas-geoportal), [Defensor del Pueblo sobre el registro de Madrid](https://www.defensordelpueblo.es/resoluciones/proliferacion-de-viviendas-de-uso-turistico-en-el-distrito-centro-de-madrid), [Baleares · Observatori de l'Habitatge](https://www.caib.es/sites/ohib/ca/pe06_estades_turistiques)
- Fianzas: [C. Valenciana](https://dadesobertes.gva.es/es/dataset/viv-reg-fia-2024), [Aragón](https://opendata.aragon.es/datos/catalogo/dataset/fianzas-de-alquileres-de-vivienda-depositadas-en-el-gobierno-de-aragon)
- Urbanismo: [C. Valenciana · WMS](https://www.idee.es/csw-inspire-idee/srv/api/records/spaicvWMS_VIVIENDA_PlaneamietoUrbanistico), [Madrid · GEOIDEM](https://idem.comunidad.madrid/geoidem/UsoDelSuelo/wms?request=GetCapabilities&Service=WMS&version=1.3.0), [Murcia · IDERM](https://mapas-gis-inter.carm.es/geonetwork/srv/api/records/sit_usu_pla_urb_carm_wms_md), [Castilla y León · IDECyL](https://idecyl.jcyl.es/geonetwork/static/api/records/spagobcylwmsurbvivotepla), [Euskadi · Udalplan](https://www.euskadi.eus/udalplan_es/web01-a3lurpla/es/), [Asturias](https://www.asturias.es/temas/vivienda-territorio/gestion-urbanistica-y-registro-planeamiento/sistema-gestion-almacenes-wms), [Cataluña](https://catalegs.ide.cat/geonetwork/srv/api/records/planejament-wms?language=eng)
- Catastros forales: [Gipuzkoa b5m](https://b5m.gipuzkoa.eus/web5000/es/conjuntos-datos/parcelas-catastrales-inspire), [Bizkaia](https://www.opendatabizkaia.eus/es/catalogo/parcelario-catastral), [IDEE · servicios INSPIRE](https://idee.es/en/segun-tema-inspire)
- Cédula de habitabilidad: [OCU, marzo 2026](https://www.ocu.org/fincas-y-casas/gestion/gestion-patrimonial/analisis/2026/03/cedula-habitabilidad)

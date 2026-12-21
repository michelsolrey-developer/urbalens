# Lecciones

Lo aprendido trabajando en Urbalens, para no repetir errores. Una lección por apartado: qué pasó, la regla y cómo
comprobarla. Se añade una nueva cada vez que algo falla o se corrige dos veces.

## Producto y textos

### No inventar progreso
La espera del informe no puede fingir qué fuente ha terminado: el servidor responde de una vez. Se enseñan las fuentes
que se consultan y se marcan todas juntas al acabar (`GenProgress`).
**Regla:** ninguna barra, porcentaje o «✓» que no venga de un dato real.

### Lo que se cuenta tiene que cuadrar con lo que se ve
El veredicto decía «Aclara 6 cosas» y enseñaba 3. Si se resume una lista, se dice cuántas quedan («Y 3 puntos más…»).
**Regla:** cada número de un titular se puede contar en la pantalla.

### Lenguaje de la calle, no del Catastro
«Planta 02, puerta 01» pasa a «2.º 1.ª · vivienda · 82 m²» (`unitPlain`). La referencia catastral queda plegada.
**Regla:** el código o la jerga oficial, detrás de «ver»; la palabra, con su explicación en «¿Qué significa…?».

### Pedir lo importante a la vista
Sin precio el informe no puede decir si es caro, y el precio estaba escondido en «Afinar». Ahora va junto a la dirección.
**Regla:** el dato que cambia la respuesta no puede estar plegado.

### Información con fuente, nunca asesoramiento
Cada dato lleva su fuente y el veredicto dice que es una lectura de datos oficiales, no asesoramiento jurídico.
No se afirma nada sobre la empresa titular mientras `COMPANY` en `src/lib/legal.ts` esté pendiente.

## Código

### No pisar componentes que ya existen
Se sobrescribió `CheckList.tsx` (otro componente distinto) con uno nuevo.
**Regla:** antes de crear un archivo, `ls`/`grep` el nombre. El nuevo se llamó `VisitList`.

### Tipos de letra de las imágenes OG con URL estática
`new URL("../../assets/og/x.woff", import.meta.url)` escrito entero: así Next los mete en el paquete de Vercel.
Una ruta construida con variables no se incluye y la imagen falla solo en producción.

### Después de borrar páginas temporales
`.next/dev/types` guarda tipos de rutas que ya no existen y `tsc` falla. `rm -r .next/dev/types` y otra vez typecheck.

### Datos de prueba limpios
Los fixtures (`src/lib/dev/fixtures`) usan correos `example.com` y ningún dato real de clientes: el repo se puede
leer desde fuera de la sesión. Se activan con `UL_FIXTURES=1` y nunca en producción.
Al añadir datos a `data.ts`, reinicia `npm run dev:prueba`: el servidor guarda el conjunto en memoria y una ruta
nueva que los lee da 404 aunque el código esté bien (pasó con `/plan/[token]`, 2026-12-20).
En los datos de prueba, `update(...).select()` devuelve las filas que cumplen los filtros (como Supabase); antes devolvía
`null` y la aceptación del plan fallaba solo en pruebas con «Este plan ya no está disponible» (2026-12-20).

### Estado en el navegador sin efectos que lo copien
`react-hooks/set-state-in-effect` prohíbe copiar localStorage a un estado en un efecto. Se usa `useSyncExternalStore`
con un `subscribe` propio (ver `VisitList`).

### Cada acción nueva, con su permiso
Las acciones del panel empiezan con `requireMember("clave")` (o `member("clave")` en la API), y la clave vive en
`ACTIONS` (`src/lib/agency/audit-core.ts`) con el permiso que pide. Así se comprueba el rol y queda en el registro.
**Regla:** nada de `requireMembership(` en un archivo `*actions.ts`; lo que sale fuera (publicar, enviar, compartir)
pide «aprobar», no «escribir».

## Revisión de composición

Los errores los encuentran axe y la consola; la composición, no. Antes de enseñar una pantalla:

1. **Referencia primero.** Para pantallas conocidas (acceso, ajustes, listados, vacíos), mira cómo lo resuelven dos o
   tres productos buenos y decide el enfoque antes de escribir código.
2. **`npm run composicion`** con las reglas de la pantalla en `scripts/composicion.reglas.ts` (centrado, proximidad,
   cabe sin scroll, jerarquía) y `-- --todo` para pasar las comprobaciones generales a toda la app. Sin avisos.
3. **Repasa cada captura con esta lista** (lo que la máquina no mide):
   - *Alineación:* ¿hay un eje claro? Nada queda pegado a un lado con medio lienzo vacío.
   - *Proximidad:* lo que va junto está junto (logo y tarjeta, etiqueta y campo); lo distinto, separado.
   - *Jerarquía:* una sola acción principal. Lo secundario (enlaces de ayuda, legal) es más pequeño o más claro,
     sin bajar de 4,5:1 de contraste.
   - *Tamaño:* la caja mide lo que necesita su contenido; ni campos ni márgenes de más.
   - *Equilibrio:* en escritorio, el bloque principal queda centrado en vertical o con intención clara.
   - *Aire:* el espacio entre bloques sigue una escala (8, 12, 16, 24, 32…), no números sueltos.
   - *Ruido:* quita lo que no ayuda a hacer la tarea de esa pantalla.
4. **Cada corrección de diseño que llegue de Michel se convierte en regla** en `composicion.reglas.ts` o en esta
   lista, para que no vuelva a pasar.

## Revisar rápido

- `npm run capturas`: 21 capturas en escritorio y móvil, comparadas píxel a píxel con `tests/capturas/referencia`,
  más axe (WCAG 2.1 AA). Tras un cambio visual buscado: `npm run capturas -- --actualizar` y commit de la referencia.
- `/dev/peores-casos` (solo en local): textos larguísimos, cero elementos, números extremos. Si algo se sale a 320 px,
  la captura lo avisa.
- El embudo (`funnel_daily` en Supabase) dice dónde se queda la gente y cuánto tarda el informe (p50 y p90).
- GitHub Actions pasa typecheck, lint y tests en cada push a `main`.
- Las páginas públicas con enlace de token (`/visita/`, `/subir/`, `/poder/`, `/propietario/`) llevan la marca de la
  agencia, no la de Urbalens: cada ruta nueva de este tipo se añade a la lista de exclusión de `SiteChrome.tsx`.
- Una contraoferta deja «superada» la oferta a la que responde: al mostrar la negociación, enseña las dos (la oferta
  original y la contraoferta abierta), nunca «Sin oferta».
- Los `<textarea>` de texto normal llevan `className="input txt"`: sin `txt` salen en monoespaciada y con 240 px
  de alto (el estilo base es para pegar CSV).
- Un tablero de columnas (`.cap-board`) no puede tener ancho mínimo fijo por columna: con el menú lateral, a 1280 px
  la última columna quedaba cortada. Columnas `minmax(0, 1fr)` y menos columnas por debajo de 1180 px.
- **Plazo pactado ≠ fin del contrato (2026-12-07).** En alquiler de vivienda, al pasar la fecha pactada el contrato sigue por la prórroga anual de la LAU (arts. 9 y 10). No cortes cobros ni muestres «termina» con una fecha pasada: usa `termEnd()` («fin del periodo en curso»).
- **Tablas anchas en móvil (2026-12-07).** Una tabla con 8 columnas no cabe en 390 px: por debajo de 700 px se convierte en tarjetas con `data-label` en cada celda (ver `.rt-table`). El primer hijo de la fila puede ser `th`: usa `tr > :first-child`.
- **Fechas ISO en texto para personas (2026-12-07).** «hasta el 2030-10-01» no se lee: usa `fecha()` («1 de octubre de 2030») en textos generados.
- **Ningún campo de formulario se llama `reset` ni `submit` (2026-12-19).** `form.reset` queda tapado por el campo y React falla al limpiar el formulario tras la acción («fiber.reset is not a function»). Usa otro nombre (`defecto`).
- **Enlaces mágicos abiertos en otro navegador (2026-12-19).** Con PKCE, el enlace del email solo funciona en el navegador que lo pidió: abierto desde Gmail en Chrome tras pedirlo en Safari, el canje falla y la persona vuelve al login sin saber por qué. El callback acepta `token_hash` (sirve en cualquier navegador) y, si falla, dice el motivo con `?error=navegador`. El acceso principal es email y contraseña; el enlace queda como alternativa.
- **Las pantallas de acceso van solas (2026-12-19).** `/login` y `/clave` no llevan menú ni pie (`SiteChrome` las deja fuera): solo logo, idioma y una tarjeta centrada sobre el degradado de marca (`AuthShell`). Tarjeta sólida, sin cristal.
- **Medir con Playwright: `boundingBox()` da `width`/`height` (2026-12-19).** Si lo lees como `w`/`h`, todas las medidas salen `NaN` y ninguna regla falla. Prueba siempre una regla imposible para ver que avisa.
- **El móvil se mide con pantalla táctil (2026-12-19).** Un contexto de 390 px sin `isMobile` ni `hasTouch` no activa `@media (pointer: coarse)` y da cientos de avisos falsos de zona táctil. Usa siempre los dos.
- **Más zona táctil sin recargar el diseño (2026-12-19).** Si un control pequeño se ve bien (chips, filtros, «Añadir»), amplía la zona con un `::after` absoluto e invisible en `(pointer: coarse)` en vez de hacerlo más grande. Pestañas que no caben en el móvil: una sola fila que se desliza, no varias filas.
- **Validar antes de crear el cliente de Supabase (2026-12-19).** `createClient()` lanza si falta configuración: primero se validan los campos y la creación va dentro de `try`, con un error en español en pantalla.
- **Un menú ⋯ que envía un formulario se cierra después del clic (2026-12-20).** Si el menú se desmonta en el mismo clic, el botón `type="submit"` sale del DOM antes de enviar y la acción no llega. `MoreMenu` cierra con `setTimeout(…, 0)`. Las acciones que borran o quitan acceso confirman en un `<Modal>` con `form={id}`, nunca con `confirm()`.
- **Una columna lateral larga no se apila al final en móvil (2026-12-20).** En el caso, el trabajo y las personas quedaban debajo de toda la conversación. Por debajo de 1100 px la columna se esconde y se abre en hojas (`<Modal>`) desde un resumen de una línea arriba («Trabajo · paso 3 de 6») y un botón al final.
- **Curvas suaves que inventan datos (2026-12-20).** Una curva Catmull-Rom junto a un pico (0, 0, 4, 0) baja de cero y dibuja altas negativas. Para series de conteo usa `monotonePath()` (`src/lib/chart-path.ts`), que nunca se sale del rango de los datos.
- **Gráficas SVG en móvil (2026-12-20).** Un `viewBox` de 560 en 330 px reduce el texto a la mitad: en móvil sube el tamaño del texto del SVG y enseña una etiqueta de cada dos. Si la gráfica no aporta en el inicio, deja la cifra y enlaza a la página completa.
- **Clases de utilidad que tocan tablas (2026-12-20).** `.stack` (rejilla) también caía en `table.stack` y desmontaba la tabla en escritorio: títulos fuera de su columna y filas a medio ancho, en Inmuebles y Contactos. `table.stack` vuelve a `display: table` y la revisión de composición comprueba en cada tabla que cada título queda encima de su columna y que las filas llenan el ancho.
- **No ofrecer una acción que no puede salir bien (2026-12-20).** «Publicar» en un inmueble al que le faltan datos solo llevaba a «Faltan datos». Si falta algo, el botón es «Completar datos», que dice qué falta y lleva a la ficha.
- **Columnas nuevas en los datos de prueba (2026-12-21).** El cliente falso deja pasar `eq()` cuando la fila no tiene la columna: al añadir `building_id`, todos los inmuebles de prueba «eran» de cada edificio. Cada columna nueva se pone a `null` en la fábrica de filas de `fixtures/data.ts`.

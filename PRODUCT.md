# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Urbalens tiene dos públicos con productos distintos:

- **Particulares que buscan vivienda de alquiler o de compra** (B2C). Llegan con varios anuncios abiertos, poco tiempo y miedo a equivocarse o a ser estafados. Usan el informe sobre todo en el móvil, mientras buscan en los portales o de camino a una visita, y también en el ordenador para comparar con calma. El mismo informe sirve a inquilinos y a compradores: el veredicto y el coste cambian según la operación.
- **Inmobiliarias de 2 a 20 personas** (B2B), en España, empezando por Barcelona y Mallorca. Gestionan expedientes, anuncios, interesados y visitas desde el panel.

## Product Purpose

Que quien busca casa sepa, con datos oficiales y con su fuente, si un piso merece la pena: primero **si visitarlo o descartarlo** y, después, **qué revisar antes de ofertar o firmar**. Éxito: que la persona tome esa decisión en un minuto y la sostenga después con el detalle.

Para las agencias, que cada inmueble esté trabajado (documentación, anuncio, interesados, visitas) por agentes de IA que preparan y una persona que aprueba.

## Positioning

Cruza más de 20 fuentes públicas oficiales por dirección o referencia catastral: Catastro, ayuntamiento, comunidad autónoma, SNCZI, registros de pisos turísticos y de certificados energéticos, y planeamiento. Cada dato lleva su fuente. Los portales muestran lo que dice el anunciante; Urbalens contrasta el anuncio con los registros.

## Operating Context

- **Informe por dirección o referencia catastral:** vista previa sin registro; informe completo de pago (9,99 € por piso) o con suscripción (19,99 €/mes hasta 3 pisos, 29,99 €/mes ilimitados). La nota simple del Registro es un extra de 12,99 €.
- **Herramientas existentes para particulares:** comparador de barrios (Barcelona), comprobador de renta en zona tensionada y lector de documentos (actas, nota simple, ITE, certificados).
- **Cobertura:** completa en Barcelona ciudad; en el resto de España, por ahora solo fuentes estatales (fase 1 hecha en noviembre de 2026).

## Capabilities and Constraints

- Información con fuente, **nunca asesoramiento jurídico**. Textos de la interfaz en español; la web es bilingüe (es/en).
- No se guardan nombres ni DNI de los documentos que sube un particular.
- **Decisiones abiertas:**
  - veredicto a partir del enlace o la captura de un anuncio;
  - «Mis pisos» (guardar y comparar candidatos);
  - perfil personal (trabajo, hijos, mascotas);
  - pase de búsqueda de 3 meses.

## Brand Commitments

- Nombre: Urbalens.
- Lema del producto para agencias: «Cada inmueble, trabajado. Tú decides.»
- Tono directo, sin jerga, en segunda persona («tú»).
- El fundador pide quitar la estética genérica de «hecho con IA».

## Evidence on Hand

- Datos y textos reales del informe en `src/lib/report/build.ts`.
- No hay testimonios, clientes ni cifras de uso publicables: no se inventan.

## Product Principles

1. **La decisión primero, el detalle después.** Lo que cambia la decisión va arriba; lo demás, plegado.
2. **Cada dato con su fuente**, y diciendo claramente lo que no sabemos.
3. **Hablar de la vida de la persona**, no de la base de datos: ruido, coste al mes, qué preguntar.
4. **Simple de entender** para alguien que nunca ha comprado ni alquilado.

## Accessibility & Inclusion

Lectura cómoda en el móvil a pleno sol: contraste alto y textos de al menos 15–16 px. El estado (bien, atención, problema) nunca se indica solo con el color.

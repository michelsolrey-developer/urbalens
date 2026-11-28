---
version: 1
slug: "src-components-reportview-tsx"
primary_target: "src/components/ReportView.tsx"
related_targets: []
---

# Informe para particulares 2.0

Scope: el informe de una vivienda para particulares (alquiler o compra), en el móvil primero. Visitor mode: Read.
Audience and job: quien busca piso decide primero si visitar o descartar, y después qué revisar antes de ofertar o firmar.
Constraints: datos oficiales con fuente, nunca asesoramiento jurídico; sin claims inventados; misma marca Urbalens.

## Direction contract

THESIS: el informe responde las preguntas de quien busca casa, en su orden y en su lenguaje («¿Lo visito?», «¿Es buen precio?», «¿Cuánto me costará al mes?», «¿Qué pregunto en la visita?», «¿Cómo es vivir aquí?», «¿Qué reviso antes de firmar?»). Rechaza el informe por fuentes y secciones técnicas (edificio, riesgos, entorno) con tarjetas iguales.
OWN-WORLD: el mundo de Urbalens: fondo claro neutro, tinta casi negra y verde petróleo como único acento. Instrument Serif solo para la dirección y para la respuesta de cada pregunta; Geist para el texto. La gravedad se escribe con palabra e icono dibujado («A favor», «Atención», «Problema»), nunca solo con color. Números tabulares.
STORY: en un minuto el lector sabe si merece la visita y por qué, cuánto le costará de verdad y qué tiene que preguntar; el detalle y las fuentes quedan plegados al final, para cuando quiera comprobarlo.
FIRST VIEWPORT: en el móvil, la dirección y los datos del piso; justo debajo, «¿Lo visito?» con la respuesta grande en la tipografía serif y tres hallazgos con su gravedad. En el ordenador, a la izquierda el índice de preguntas, cada una con su estado, y a la derecha la columna de lectura.
FORM: «Tus preguntas», con la disciplina de la ficha de inspección. Posición 1 de mi lista; repartida por el sorteo como tercera carta y elegida por recomendación con aprobación del usuario. seed:e2418cb62f0e38ef
FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance

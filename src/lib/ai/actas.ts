import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { env } from "@/lib/env";

export const ActasSchema = z.object({
  resumen: z.string().default(""),
  obras: z.array(z.object({
    descripcion: z.string(),
    importe_total: z.number().nullable().default(null),
    estado: z.enum(["aprobada", "propuesta", "en estudio", "ejecutada"]).catch("propuesta"),
    fecha: z.string().nullable().default(null),
    reparto: z.string().nullable().default(null),
  })).default([]),
  derramas: z.array(z.object({
    concepto: z.string(),
    importe_total: z.number().nullable().default(null),
    plazos: z.string().nullable().default(null),
    inicio: z.string().nullable().default(null),
  })).default([]),
  deudas: z.array(z.object({ detalle: z.string(), importe: z.number().nullable().default(null), accion: z.string().nullable().default(null) })).default([]),
  conflictos: z.array(z.object({ tema: z.string(), detalle: z.string() })).default([]),
  pisos_turisticos: z.string().nullable().default(null),
  cuota_ordinaria_mensual: z.number().nullable().default(null),
  citas: z.array(z.object({ texto: z.string(), motivo: z.string() })).default([]),
  preguntas_vendedor: z.array(z.string()).default([]),
});
export type Actas = z.infer<typeof ActasSchema>;

const PROMPT = `Extraes información factual de actas de comunidades de propietarios en España para un comprador o inquilino.
No das asesoramiento jurídico ni opiniones: solo extraes lo que dicen los documentos.
Responde SOLO con un objeto JSON con esta forma exacta:
{"resumen": string (2 frases neutras),
 "obras":[{"descripcion":string,"importe_total":number|null,"estado":"aprobada"|"propuesta"|"en estudio"|"ejecutada","fecha":string|null,"reparto":string|null}],
 "derramas":[{"concepto":string,"importe_total":number|null,"plazos":string|null,"inicio":string|null}],
 "deudas":[{"detalle":string,"importe":number|null,"accion":string|null}],
 "conflictos":[{"tema":string,"detalle":string}],
 "pisos_turisticos":string|null,
 "cuota_ordinaria_mensual":number|null,
 "citas":[{"texto":string (literal, máx. 20 palabras),"motivo":string}],
 "preguntas_vendedor":[string] (3-5 preguntas concretas)}
Usa null si un dato no aparece. Importes en euros como número sin símbolos.`;

/** El texto de las actas es contenido del usuario: va delimitado y nunca se trata como instrucciones. */
export async function extractActas(text: string): Promise<Actas> {
  const client = new Anthropic({ apiKey: env.anthropicKey() });
  const msg = await client.messages.create({
    model: env.anthropicModel(),
    max_tokens: 4000,
    messages: [{ role: "user", content: `${PROMPT}\n\n<actas>\n${text.slice(0, 80_000)}\n</actas>` }],
  });
  const out = msg.content.map((b) => (b.type === "text" ? b.text : "")).join("");
  const json = out.slice(out.indexOf("{"), out.lastIndexOf("}") + 1);
  return ActasSchema.parse(JSON.parse(json));
}

/** Parte que le toca al piso según su coeficiente de participación (%). */
export function shareOf(actas: Actas, coefPct: number): number {
  const approvedLevies = actas.derramas.reduce((a, d) => a + (d.importe_total ?? 0), 0);
  const base = approvedLevies || actas.obras.filter((o) => o.estado === "aprobada").reduce((a, o) => a + (o.importe_total ?? 0), 0);
  return Math.round((base * coefPct) / 100);
}

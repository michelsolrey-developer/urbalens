import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { askClaude } from "@/lib/ai/claude";
import { applyStrings, collectStrings, hashOf, parseTranslations, TRANSLATE_SYSTEM } from "./translate-core";
import type { Lang } from "@/i18n/core";

type Content = { sections: unknown; summary: unknown };
type Stored = { hash: string; sections: unknown; summary: unknown; at: string };

const CHUNK = 220;

/** Traduce con IA los textos del informe y guarda el resultado. Devuelve null si no se pudo. */
export async function translateReport(id: string): Promise<Stored | null> {
  const db = createAdminClient();
  const { data: r } = await db.from("reports").select("sections, summary, translations").eq("id", id).maybeSingle();
  if (!r) return null;
  const hash = hashOf({ s: r.sections, m: r.summary });
  const prev = (r.translations as { en?: Stored } | null)?.en;
  if (prev?.hash === hash) return prev;
  const strings = collectStrings({ sections: r.sections, summary: r.summary });
  const map = new Map<string, string>();
  for (let i = 0; i < strings.length; i += CHUNK) {
    const part = strings.slice(i, i + CHUNK);
    const out = await askClaude({ system: TRANSLATE_SYSTEM, prompt: JSON.stringify(part), maxTokens: 32000, effort: "low" });
    const tr = parseTranslations(out, part.length);
    if (!tr) return null;
    part.forEach((s, k) => map.set(s, tr[k]));
  }
  const en: Stored = { hash, sections: applyStrings(r.sections, map), summary: applyStrings(r.summary, map), at: new Date().toISOString() };
  await db.from("reports").update({ translations: { ...((r.translations as object) ?? {}), en } }).eq("id", id);
  return en;
}

/**
 * Contenido del informe en el idioma pedido. En inglés usa la traducción guardada si sigue siendo del
 * mismo contenido; si no la hay, devuelve el original y marca «pending» para lanzar la traducción.
 */
export function reportContent(r: Content & { translations?: unknown }, lang: Lang): Content & { pending: boolean } {
  if (lang === "es") return { sections: r.sections, summary: r.summary, pending: false };
  const en = (r.translations as { en?: Stored } | null)?.en;
  if (en && en.hash === hashOf({ s: r.sections, m: r.summary })) return { sections: en.sections, summary: en.summary, pending: false };
  return { sections: r.sections, summary: r.summary, pending: true };
}

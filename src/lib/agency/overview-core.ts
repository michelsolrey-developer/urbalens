/* Vista general: lo pendiente de aprobar y lo que los agentes están haciendo ahora (puro: tiene tests). */
import { parseRejection } from "./doc-verify";

export type ApprovalKind = "anuncio" | "contrato" | "documento" | "rechazo" | "interesado";
export type Approval = {
  key: string; kind: ApprovalKind; level: "amber" | "info" | "red";
  assetId: string; asset: string; title: string; text: string; agent: string; at: string;
  /** Para los anuncios: se puede aprobar desde aquí. */
  canApprove?: boolean;
  /** Enlaces de las dos acciones de la tarjeta. */
  review: string; primary: { label: string; href?: string };
};

type AssetRef = { id: string; label: string };

/** Lo que espera a una persona, lo más reciente primero. Los rechazos solo de los últimos 7 días. */
export function buildApprovals(i: {
  assets: Map<string, AssetRef>;
  listings: { asset_id: string; generated_at: string; warnings: string[] }[];
  contracts: { id: string; asset_id: string; kind: string; generated_at: string | null; updated_at: string }[];
  docs: { id: string; asset_id: string; label: string; created_at: string }[];
  rejections: { id: string; asset_id: string | null; body: string; created_at: string }[];
}, now = new Date()): Approval[] {
  const out: Approval[] = [];
  const base = (id: string) => `/panel/inmuebles/${id}`;
  for (const l of i.listings) {
    const a = i.assets.get(l.asset_id); if (!a) continue;
    out.push({ key: `anuncio:${a.id}`, kind: "anuncio", level: l.warnings.length ? "amber" : "info", assetId: a.id, asset: a.label, title: "Anuncio listo para revisar",
      text: l.warnings[0] ?? "Redactado en castellano, catalán e inglés con los datos del expediente.", agent: "Agente de anuncios", at: l.generated_at,
      canApprove: true, review: `${base(a.id)}#anuncio`, primary: { label: "Aprobar" } });
  }
  for (const c of i.contracts) {
    const a = i.assets.get(c.asset_id); if (!a) continue;
    out.push({ key: `contrato:${c.id}`, kind: "contrato", level: "info", assetId: a.id, asset: a.label, title: `Contrato de ${c.kind === "arras" ? "arras" : "alquiler"} redactado`,
      text: "Revisa el texto y las comprobaciones antes de validarlo.", agent: "Agente de contratos", at: c.generated_at ?? c.updated_at,
      review: `${base(a.id)}/contratos/${c.id}`, primary: { label: "Revisar y validar", href: `${base(a.id)}/contratos/${c.id}` } });
  }
  for (const d of i.docs) {
    const a = i.assets.get(d.asset_id); if (!a) continue;
    out.push({ key: `documento:${d.id}`, kind: "documento", level: "info", assetId: a.id, asset: a.label, title: `${d.label}: datos por confirmar`,
      text: "Tiene datos personales: confirma lo que ha extraído la IA antes de usarlo.", agent: "Agente de documentos", at: d.created_at,
      review: `${base(a.id)}#documentos`, primary: { label: "Confirmar datos", href: `${base(a.id)}#documentos` } });
  }
  const weekAgo = now.getTime() - 7 * 86_400_000;
  for (const r of i.rejections) {
    const p = parseRejection(r.body);
    if (!p || !r.asset_id || new Date(r.created_at).getTime() < weekAgo) continue;
    const a = i.assets.get(r.asset_id); if (!a) continue;
    out.push({ key: `rechazo:${r.id}`, kind: "rechazo", level: "red", assetId: a.id, asset: a.label, title: `${p.label} rechazado`,
      text: `${p.fileName ? `${p.fileName}: ` : ""}${p.reasons} No se ha guardado.`, agent: "Agente de documentos", at: r.created_at,
      review: `/panel/asistente?pregunta=${encodeURIComponent(`¿Por qué se ha rechazado el documento de ${a.label}?`)}`, primary: { label: "Pedir el correcto", href: `${base(a.id)}#documentos` } });
  }
  return out.sort((x, y) => y.at.localeCompare(x.at));
}

export type Working = {
  key: string; assetId: string; asset: string; title: string; text: string;
  steps: { label: string; state: "ok" | "now" | "todo" | "error" }[];
  done: number | null; total: number | null; unit: string;
};

/**
 * Lo que los agentes hacen ahora: informes en marcha y documentos subidos que la IA está leyendo
 * (por inmueble, de la última hora). Sin datos de progreso no se inventa un número.
 */
export function buildWorking(i: {
  assets: Map<string, AssetRef>;
  reports: { id: string; status: string }[];
  files: { asset_id: string; name: string; status: string; created_at: string }[];
}, now = new Date()): Working[] {
  const out: Working[] = [];
  const byAsset = new Map<string, typeof i.files>();
  const hourAgo = now.getTime() - 3600_000;
  for (const f of i.files) if (new Date(f.created_at).getTime() >= hourAgo) byAsset.set(f.asset_id, [...(byAsset.get(f.asset_id) ?? []), f]);
  for (const [id, files] of byAsset) {
    const a = i.assets.get(id);
    if (!a || !files.some((f) => f.status === "subido")) continue;
    const done = files.filter((f) => f.status !== "subido").length;
    const sorted = [...files].sort((x, y) => x.created_at.localeCompare(y.created_at));
    let marked = false;
    const steps = sorted.slice(0, 5).map((f) => {
      const state: Working["steps"][number]["state"] = f.status === "subido" ? (marked ? "todo" : ((marked = true), "now")) : f.status === "error" ? "error" : "ok";
      return { label: f.name, state };
    });
    out.push({ key: `docs:${id}`, assetId: id, asset: a.label, title: "Agente trabajando…", text: "Leyendo los documentos subidos y comprobándolos con el expediente", steps, done, total: files.length, unit: "documentos" });
  }
  for (const r of i.reports) {
    const a = i.assets.get(r.id); if (!a) continue;
    out.push({ key: `informe:${r.id}`, assetId: r.id, asset: a.label, title: r.status === "generando" ? "Generando el informe…" : "Informe en cola…",
      text: r.status === "generando" ? "Consultando el Catastro y las fuentes oficiales" : "Empezará en cuanto termine el anterior", steps: [], done: null, total: null, unit: "" });
  }
  return out;
}

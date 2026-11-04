import { DOC_LABEL, type DocKind } from "@/lib/agency/alerts";
import { MB } from "@/lib/agency/files-core";
import { locale, makeT, type Lang } from "@/i18n/core";
import { tr, trSentences } from "@/i18n/dict";
import { REJECT_PREFIX } from "@/lib/agency/doc-verify";
import { DeleteFileButton } from "./MediaManager";

type F = { id: string; category: string; name: string; mime: string; size: number; status: string; error: string | null; doc_kind: string | null; room: string | null; ai_description: string | null; created_at: string; url: string | null; canDelete?: boolean };

const size = (b: number) => (b >= MB ? `${(b / MB).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);

function Status({ f, lang }: { f: F; lang: Lang }) {
  const t = makeT(lang);
  if (f.status === "error" && f.error?.startsWith(REJECT_PREFIX)) return <span className="chip no"><i />{t("Rechazado", "Rejected")}</span>;
  if (f.status === "error") return <span className="chip no" title={f.error ?? undefined}><i />{t("No se pudo leer", "Couldn't read")}</span>;
  if (f.doc_kind && f.doc_kind !== "otro") return <span className="chip ok"><i />{tr(DOC_LABEL[f.doc_kind as DocKind] ?? f.doc_kind, lang)}</span>;
  if (f.status === "leido" && f.category === "documento") return <span className="chip"><i />{t("Guardado", "Saved")}</span>;
  return <span className="chip"><i />{t("Guardado", "Saved")}</span>;
}

/** Documentos subidos: original guardado, con lo que la IA ha detectado. */
export function DocumentFiles({ files, lang = "es" }: { files: F[]; lang?: Lang }) {
  if (!files.length) return null;
  return (
    <ul className="doclist">{files.map((f) => (
      <li key={f.id}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <a href={f.url ?? "#"} target="_blank" rel="noreferrer"><b className="fg-name">{f.name}</b></a>
          <div className="muted" style={{ fontSize: 12.5 }}>{size(f.size)} · {new Date(f.created_at).toLocaleDateString(locale(lang))}{f.error && f.status !== "leido" && !f.error.startsWith(REJECT_PREFIX) ? ` · ${tr(f.error, lang)}` : ""}</div>
          {f.error?.startsWith(REJECT_PREFIX) && <div className="doc-reject" role="note"><b>{makeT(lang)("No es de este inmueble o está incompleto:", "Not this property's, or incomplete:")}</b> {trSentences(f.error.slice(REJECT_PREFIX.length), lang)}</div>}
        </div>
        <span className="mm-doc-actions"><Status f={f} lang={lang} />{f.canDelete !== false && <DeleteFileButton id={f.id} name={f.name} />}</span>
      </li>
    ))}</ul>
  );
}

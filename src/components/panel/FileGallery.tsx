import { DOC_LABEL, type DocKind } from "@/lib/agency/alerts";
import { MB } from "@/lib/agency/files-core";
import { locale, makeT, type Lang } from "@/i18n/core";
import { tr } from "@/i18n/dict";

type F = { id: string; category: string; name: string; mime: string; size: number; status: string; error: string | null; doc_kind: string | null; room: string | null; ai_description: string | null; created_at: string; url: string | null };

const size = (b: number) => (b >= MB ? `${(b / MB).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);

function Status({ f, lang }: { f: F; lang: Lang }) {
  const t = makeT(lang);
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
          <div className="muted" style={{ fontSize: 12.5 }}>{size(f.size)} · {new Date(f.created_at).toLocaleDateString(locale(lang))}{f.error && f.status !== "leido" ? ` · ${tr(f.error, lang)}` : ""}</div>
        </div>
        <Status f={f} lang={lang} />
      </li>
    ))}</ul>
  );
}

/** Fotos, planos y vídeos del inmueble. */
export function MediaGallery({ files, lang = "es" }: { files: F[]; lang?: Lang }) {
  const t = makeT(lang);
  if (!files.length) return <p className="muted" style={{ margin: 0, fontSize: 13.5 }}>{t("Aún no hay fotos ni vídeos. El agente de anuncios los usará para describir el inmueble.", "No photos or videos yet. The listings agent will use them to describe the property.")}</p>;
  return (
    <div className="fg-grid">{files.map((f) => (
      <figure key={f.id} className="fg-item">
        {f.mime.startsWith("image/") && f.url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <a href={f.url} target="_blank" rel="noreferrer"><img src={f.url} alt={f.ai_description ?? f.name} loading="lazy" /></a>
        ) : f.mime.startsWith("video/") && f.url ? (
          <video src={f.url} controls preload="none" />
        ) : (
          <a className="fg-file" href={f.url ?? "#"} target="_blank" rel="noreferrer">{f.category === "plano" ? t("Plano", "Floor plan") : t("Archivo", "File")}<span>{f.mime.split("/")[1]?.toUpperCase()}</span></a>
        )}
        <figcaption>
          <b>{f.room ? f.room[0].toUpperCase() + f.room.slice(1) : f.category === "video" ? t("Vídeo", "Video") : f.category === "plano" ? t("Plano", "Floor plan") : f.name}</b>
          {f.ai_description && <span>{f.ai_description}</span>}
          <span className="muted">{size(f.size)}</span>
        </figcaption>
      </figure>
    ))}</div>
  );
}

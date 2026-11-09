import { makeT, type Lang } from "@/i18n/core";
import { tr } from "@/i18n/dict";
import type { PrepFact, PrepQuestion } from "@/lib/agency/visit-core";

type Doc = { kind: string; label: string; status: "registro" | "no_aplica" | "falta" | "caducado" | "caduca" | "vigente"; required: boolean; why: string | null };
type Contact = { name: string; phone: string | null; email: string | null; links: { tel: string | null; whatsapp: string | null; map: string | null } } | null;

const STATUS: Record<Doc["status"], [string, string, string]> = {
  vigente: ["ok", "Lo tenemos", "We have it"], registro: ["ok", "En el registro", "In the registry"], no_aplica: ["", "No aplica", "Not needed"],
  caduca: ["warn", "Caduca pronto", "Expires soon"], caducado: ["no", "Caducado", "Expired"], falta: ["no", "Pedir", "Request"],
};

/**
 * Preparar la visita: la ficha que el agente lee de camino. Datos oficiales con su fuente, lo que
 * hay que confirmar, qué documentos pedir y el contacto. Información, nunca asesoramiento jurídico.
 */
export function VisitPrep({ lang, address, visit, contact, facts, questions, docs, holders, reportPending, requestPanel }: {
  lang: Lang; address: string | null;
  visit: { when: string; body: string } | null;
  contact: Contact; facts: PrepFact[]; questions: PrepQuestion[]; docs: Doc[];
  /** A quién se piden los documentos que faltan (propietario o administrador de fincas). */
  holders: Record<string, "propietario" | "administrador">;
  reportPending: boolean; requestPanel: React.ReactNode;
}) {
  const t = makeT(lang);
  const L = (x: string) => tr(x, lang);
  const toAsk = docs.filter((d) => d.status === "falta" || d.status === "caducado");
  const rest = docs.filter((d) => d.status !== "falta" && d.status !== "caducado" && d.status !== "no_aplica");
  return (
    <div className="vp">
      <section className="card vp-card vp-meet">
        <div className="vp-meet-main">
          <div className="eyebrow">{t("La visita", "The viewing")}</div>
          {visit ? <h2 className="vp-when">{visit.when}</h2> : <h2 className="vp-when muted">{t("Sin visita en la agenda", "No viewing in the agenda")}</h2>}
          <p className="muted t-14" style={{ margin: 0 }}>{[visit?.body, contact?.name && !visit?.body?.includes(contact.name) ? contact.name : null].filter(Boolean).join(" · ") || t("Añade al propietario como contacto del inmueble para tenerlo a mano.", "Add the owner as a contact of the property to have them at hand.")}</p>
        </div>
        <div className="vp-actions">
          {contact?.links.tel && <a className="btn ghost" href={contact.links.tel}>{t("Llamar", "Call")}</a>}
          {contact?.links.whatsapp && <a className="btn ghost" href={contact.links.whatsapp} target="_blank" rel="noopener noreferrer">WhatsApp</a>}
          {address && <a className="btn ghost" href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`} target="_blank" rel="noopener noreferrer">{t("Cómo llegar", "Directions")}</a>}
        </div>
      </section>

      {reportPending && (
        <section className="card vp-card vp-pending" role="status"><span className="ov-shimmer">{t("Preparando los datos oficiales…", "Preparing the official data…")}</span><span className="muted t-14">{t("En uno o dos minutos tendrás aquí el Catastro, el edificio y los riesgos del inmueble.", "In a minute or two you'll have the Cadastre, the building and the property's risks here.")}</span></section>
      )}

      <section className="card vp-card" aria-labelledby="vp-q">
        <div className="vp-h"><h2 id="vp-q">{t("A confirmar en la visita", "To check at the viewing")}</h2>{questions.length > 0 && <span className="badge">{questions.length}</span>}</div>
        {questions.length ? (
          <ol className="vp-qs">
            {questions.map((q, i) => (
              <li key={i}><span className={`ov-dot ${q.level}`} aria-hidden="true" /><div><b>{L(q.question)}</b><p>{L(q.detail)}</p><small>{t("Fuente", "Source")}: {L(q.source)}</small></div></li>
            ))}
          </ol>
        ) : <p className="muted" style={{ margin: 0 }}>{reportPending ? t("Aparecerán en cuanto esté el informe.", "They'll appear as soon as the report is ready.") : t("Nada que señalar en los datos oficiales. Fíjate en el estado general y en las instalaciones.", "Nothing to flag in the official data. Look at the general condition and the installations.")}</p>}
      </section>

      <section className="card vp-card" aria-labelledby="vp-f">
        <div className="vp-h"><h2 id="vp-f">{t("Lo que ya sabemos", "What we already know")}</h2></div>
        {facts.length ? (
          <dl className="vp-facts">{facts.map((f, i) => <div key={i}><dt>{L(f.label)}</dt><dd>{L(f.value)}<small>{L(f.source)}</small></dd></div>)}</dl>
        ) : <p className="muted" style={{ margin: 0 }}>{t("Todavía no hay datos oficiales de este inmueble.", "There's no official data for this property yet.")}</p>}
      </section>

      <section className="card vp-card" aria-labelledby="vp-d">
        <div className="vp-h"><h2 id="vp-d">{t("Documentos que pedir", "Documents to request")}</h2>{toAsk.length > 0 && <span className="badge warn">{toAsk.length}</span>}</div>
        <ul className="vp-docs">
          {[...toAsk, ...rest].map((d) => {
            const [cls, es, en] = STATUS[d.status];
            const who = holders[d.kind];
            const ask = d.status === "falta" || d.status === "caducado";
            const label = ask && who ? (who === "administrador" ? t("Pedir al administrador", "Ask the property manager") : t("Pedir al propietario", "Ask the owner")) : t(es, en);
            return <li key={d.kind}><div><b>{L(d.label)}</b>{d.why && <small>{L(d.why)}</small>}</div><span className={`chip ${cls}`}><i />{label}</span></li>;
          })}
        </ul>
        {toAsk.length > 0 && requestPanel}
      </section>

      <p className="muted t-12 vp-note">{t("Datos de fuentes oficiales para preparar la visita. Es información, no asesoramiento jurídico.", "Data from official sources to prepare the viewing. It's information, not legal advice.")}</p>
    </div>
  );
}

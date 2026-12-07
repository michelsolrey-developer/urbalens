"use client";
import { useEffect, useState, useSyncExternalStore } from "react";
import { useT } from "@/i18n/client";

type Who = "ia" | "persona";
type Step = { who: Who; text: string; by?: string };
type Case = { id: string; tab: string; title: string; sub: string; steps: Step[] };

const reduceQuery = "(prefers-reduced-motion: reduce)";
const subscribe = (fn: () => void) => { const m = matchMedia(reduceQuery); m.addEventListener("change", fn); return () => m.removeEventListener("change", fn); };

/**
 * Tres casos del día a día de una agencia, paso a paso. Cada paso dice quién lo hace: la IA o una persona.
 * Se reproducen solos (se pueden pausar o pasar al siguiente caso). Con movimiento reducido se ven enteros y quietos.
 * Son ejemplos con datos inventados, y lo dicen.
 */
export function AgencyCases() {
  const t = useT();
  const reduce = useSyncExternalStore(subscribe, () => matchMedia(reduceQuery).matches, () => true);
  const CASES: Case[] = [
    {
      id: "captar", tab: t("Inmueble nuevo", "New listing"),
      title: t("Un propietario os encarga su piso", "An owner hands you their flat"),
      sub: t("De la primera visita al anuncio listo para los portales.", "From the first viewing to a listing ready for the portals."),
      steps: [
        { who: "ia", text: t("Encuentra la referencia catastral: 82 m² construidos, edificio de 1962.", "Finds the cadastral reference: 82 m² built, building from 1962.") },
        { who: "persona", text: t("En la visita dictas lo que ves: «tres habitaciones, sin ascensor, cocina reformada».", "At the viewing you dictate what you see: \"three bedrooms, no lift, renovated kitchen\"."), by: "Laura" },
        { who: "ia", text: t("Lo pasa a la ficha y marca cada cambio antes de guardar.", "Turns it into the listing data and marks each change before saving.") },
        { who: "ia", text: t("Redacta el anuncio en castellano, catalán e inglés, con la fuente de cada dato.", "Writes the listing in Spanish, Catalan and English, with the source of every figure.") },
        { who: "persona", text: t("Revisas el anuncio y lo apruebas.", "You review the listing and approve it."), by: "Laura" },
        { who: "ia", text: t("Lo deja publicado en el feed de portales.", "Publishes it on the portal feed.") },
      ],
    },
    {
      id: "interesado", tab: t("Interesado", "Enquiry"),
      title: t("Llega un interesado de Idealista a las 23:30", "An Idealista enquiry arrives at 11:30 pm"),
      sub: t("Nadie de la agencia está despierto. El interesado no espera a mañana.", "Nobody at the agency is awake. The buyer doesn't wait until morning."),
      steps: [
        { who: "ia", text: t("Lee el correo del portal y crea el contacto con el inmueble que pide.", "Reads the portal email and creates the contact with the property they asked about.") },
        { who: "ia", text: t("Le contesta en su idioma con un enlace para elegir hora de visita.", "Replies in their language with a link to pick a viewing time.") },
        { who: "ia", text: t("El interesado reserva el jueves a las 18:00.", "The buyer books Thursday at 6 pm.") },
        { who: "persona", text: t("Por la mañana ves la visita en el calendario y la confirmas.", "In the morning you see the viewing in the calendar and confirm it."), by: "Marc" },
      ],
    },
    {
      id: "papeles", tab: t("Documentación", "Paperwork"),
      title: t("La cédula caduca antes de firmar", "The habitability certificate expires before signing"),
      sub: t("Lo que antes se descubría en la notaría, ahora se ve con semanas de margen.", "What used to surface at the notary now shows up weeks ahead."),
      steps: [
        { who: "ia", text: t("Lee los documentos del expediente: la cédula de habitabilidad caduca el 14 de marzo.", "Reads the documents in the file: the habitability certificate expires on 14 March.") },
        { who: "ia", text: t("Te avisa y prepara un enlace para que el propietario suba la nueva.", "Alerts you and prepares a link for the owner to upload the new one.") },
        { who: "persona", text: t("Envías el enlace al propietario.", "You send the link to the owner."), by: "Marc" },
        { who: "ia", text: t("Comprueba la nueva cédula y actualiza el expediente.", "Checks the new certificate and updates the file.") },
      ],
    },
  ];

  const [{ ci, shown }, setSt] = useState({ ci: 0, shown: 1 });
  const [paused, setPaused] = useState(false);
  const cur = CASES[ci];
  const next = CASES[(ci + 1) % CASES.length];
  const lens = CASES.map((c) => c.steps.length).join(",");
  const go = (i: number) => setSt({ ci: i, shown: 1 });

  useEffect(() => {
    if (reduce || paused) return;
    const n = lens.split(",").map(Number);
    const id = setInterval(() => {
      setSt((s) => (s.shown < n[s.ci] ? { ...s, shown: s.shown + 1 } : { ci: (s.ci + 1) % n.length, shown: 1 }));
    }, 2200);
    return () => clearInterval(id);
  }, [reduce, paused, lens]);

  const visible = reduce || paused ? cur.steps.length : shown;
  const WHO = { ia: t("IA", "AI"), persona: t("Persona", "Person") };

  return (
    <div className="acs">
      <div className="acs-tabs" role="tablist" aria-label={t("Casos", "Cases")}>
        {CASES.map((c, i) => (
          <button key={c.id} type="button" role="tab" id={`acs-tab-${c.id}`} aria-controls="acs-panel" aria-selected={i === ci} className={i === ci ? "on" : ""} onClick={() => go(i)}>{c.tab}</button>
        ))}
      </div>
      <div className="acs-panel" id="acs-panel" role="tabpanel" aria-labelledby={`acs-tab-${cur.id}`}>
        <div className="acs-head">
          <span className="acs-n">{t(`Caso ${ci + 1} de ${CASES.length}`, `Case ${ci + 1} of ${CASES.length}`)}</span>
          <h3>{cur.title}</h3>
          <p>{cur.sub}</p>
        </div>
        <ol className="acs-steps">
          {cur.steps.map((s, i) => (
            <li key={`${cur.id}-${i}`} className={`acs-step ${s.who}${i < visible ? " in" : ""}`} aria-hidden={i >= visible}>
              <span className={`acs-who ${s.who}`}>{WHO[s.who]}</span>
              <span className="acs-txt">{s.text}{s.by && <small>{t(`Lo hace ${s.by}`, `Done by ${s.by}`)}</small>}</span>
            </li>
          ))}
        </ol>
        <div className="acs-ctrl">
          {!reduce && (
            <button type="button" className="acs-btn" aria-pressed={paused} onClick={() => setPaused((p) => !p)}>
              {paused ? t("▶ Reproducir", "▶ Play") : t("❚❚ Pausar", "❚❚ Pause")}
            </button>
          )}
          <button type="button" className="acs-btn acs-next" onClick={() => go((ci + 1) % CASES.length)}>
            {t("Siguiente:", "Next:")} <b>{next.tab}</b> <span aria-hidden="true">→</span>
          </button>
        </div>
        <p className="acs-legend">
          <span><span className="acs-who ia">{WHO.ia}</span> {t("lo prepara", "prepares it")}</span>
          <span><span className="acs-who persona">{WHO.persona}</span> {t("decide y aprueba", "decides and approves")}</span>
          <span className="acs-fake">{t("Ejemplos ilustrativos con datos inventados.", "Illustrative examples with made-up data.")}</span>
        </p>
      </div>
    </div>
  );
}

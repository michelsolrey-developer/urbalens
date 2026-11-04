import { completeTaskAction } from "@/app/panel/crm-actions";
import { compileTimeline, isOverdue, isScheduled, type ActivityItem } from "@/lib/agency/activity";
import { locale, makeT, type Lang } from "@/i18n/core";
import { tr } from "@/i18n/dict";

const KIND: Record<string, [string, string]> = { nota: ["Nota", "Note"], llamada: ["Llamada", "Call"], email: ["Correo", "Email"], whatsapp: ["WhatsApp", "WhatsApp"], visita: ["Visita", "Viewing"], tarea: ["Tarea", "Task"], sistema: ["Urbalens", "Urbalens"] };

/**
 * Historial del expediente o del contacto. Lo manual aparece tal cual; las visitas y tareas futuras,
 * como agenda con «Hecha»; lo que hacen los agentes de IA y el sistema, agrupado por sección y día.
 */
export function Timeline({ items, back, docsComplete, lang = "es" }: { items: ActivityItem[]; back: string; docsComplete?: boolean; lang?: Lang }) {
  const t = makeT(lang);
  const fmt = (iso: string) => new Date(iso).toLocaleString(locale(lang), { dateStyle: "short", timeStyle: "short", timeZone: "Europe/Madrid" });
  if (!items.length) return <p className="muted" style={{ margin: 0 }}>{t("Sin actividad todavía.", "No activity yet.")}</p>;
  const entries = compileTimeline(items, { docsComplete });
  return (
    <ul className="tl">{entries.map((e) => {
      if (e.type === "group") {
        const ai = e.items.some((i) => i.actor === "ia");
        return (
          <li key={e.key} className={`tl-auto${ai ? " tl-ai" : ""}`}>
            <div className="tl-meta"><b>{ai ? t("Agentes de IA", "AI agents") : "Urbalens"}</b> · {fmt(e.at)}</div>
            <details>
              <summary><b>{tr(e.title, lang)}</b>{e.items.length > 1 && <span className="muted"> · {e.items.length} {t("registros", "entries")}</span>}</summary>
              <ul className="tl-sub">{e.items.map((i) => <li key={i.id}><span className="muted">{fmt(i.created_at)}</span> {tr(i.body, lang)}</li>)}</ul>
            </details>
          </li>
        );
      }
      const a = e.item;
      const scheduled = isScheduled(a), overdue = isOverdue(a);
      return (
        <li key={a.id} className={`tl-${a.kind}${scheduled ? " tl-next" : ""}${overdue ? " tl-late" : ""}`}>
          <div className="tl-meta"><b>{KIND[a.kind] ? t(...KIND[a.kind]) : a.kind}</b> · {a.due_at ? (scheduled ? `${t("para el", "for")} ${fmt(a.due_at)}` : fmt(a.due_at)) : fmt(a.created_at)}{overdue && <span className="chip warn" style={{ marginLeft: 6 }}><i />{t("Vencida", "Overdue")}</span>}</div>
          <div>{a.kind === "sistema" ? tr(a.body, lang) : a.body}</div>
          {scheduled && (
            <form action={completeTaskAction}><input type="hidden" name="id" value={a.id} /><input type="hidden" name="back" value={back} /><button className="btn ghost tl-done" type="submit">{t("Hecha", "Done")}</button></form>
          )}
        </li>
      );
    })}</ul>
  );
}

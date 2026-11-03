import { completeTaskAction } from "@/app/panel/crm-actions";
import { compileTimeline, isOverdue, isScheduled, type ActivityItem } from "@/lib/agency/activity";

const KIND: Record<string, string> = { nota: "Nota", llamada: "Llamada", email: "Correo", whatsapp: "WhatsApp", visita: "Visita", tarea: "Tarea", sistema: "Urbalens" };
const fmt = (iso: string) => new Date(iso).toLocaleString("es-ES", { dateStyle: "short", timeStyle: "short", timeZone: "Europe/Madrid" });

/**
 * Historial del expediente o del contacto. Lo manual aparece tal cual; las visitas y tareas futuras,
 * como agenda con «Hecha»; lo que hacen los agentes de IA y el sistema, agrupado por sección y día.
 */
export function Timeline({ items, back, docsComplete }: { items: ActivityItem[]; back: string; docsComplete?: boolean }) {
  if (!items.length) return <p className="muted" style={{ margin: 0 }}>Sin actividad todavía.</p>;
  const entries = compileTimeline(items, { docsComplete });
  return (
    <ul className="tl">{entries.map((e) => {
      if (e.type === "group") {
        const ai = e.items.some((i) => i.actor === "ia");
        return (
          <li key={e.key} className={`tl-auto${ai ? " tl-ai" : ""}`}>
            <div className="tl-meta"><b>{ai ? "Agentes de IA" : "Urbalens"}</b> · {fmt(e.at)}</div>
            <details>
              <summary><b>{e.title}</b>{e.items.length > 1 && <span className="muted"> · {e.items.length} registros</span>}</summary>
              <ul className="tl-sub">{e.items.map((i) => <li key={i.id}><span className="muted">{fmt(i.created_at)}</span> {i.body}</li>)}</ul>
            </details>
          </li>
        );
      }
      const a = e.item;
      const scheduled = isScheduled(a), overdue = isOverdue(a);
      return (
        <li key={a.id} className={`tl-${a.kind}${scheduled ? " tl-next" : ""}${overdue ? " tl-late" : ""}`}>
          <div className="tl-meta"><b>{KIND[a.kind] ?? a.kind}</b> · {a.due_at ? (scheduled ? `para el ${fmt(a.due_at)}` : fmt(a.due_at)) : fmt(a.created_at)}{overdue && <span className="chip warn" style={{ marginLeft: 6 }}><i />Vencida</span>}</div>
          <div>{a.body}</div>
          {scheduled && (
            <form action={completeTaskAction}><input type="hidden" name="id" value={a.id} /><input type="hidden" name="back" value={back} /><button className="btn ghost tl-done" type="submit">Hecha</button></form>
          )}
        </li>
      );
    })}</ul>
  );
}

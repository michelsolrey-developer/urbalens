import { completeTaskAction } from "@/app/panel/crm-actions";

const KIND: Record<string, string> = { nota: "Nota", llamada: "Llamada", email: "Correo", whatsapp: "WhatsApp", visita: "Visita", tarea: "Tarea", sistema: "Urbalens" };
type Item = { id: string; kind: string; body: string; due_at: string | null; done_at: string | null; created_at: string };

/** Historial de actividad (notas, llamadas, tareas y lo que hacen los agentes de IA). */
export function Timeline({ items, back }: { items: Item[]; back: string }) {
  if (!items.length) return <p className="muted" style={{ margin: 0 }}>Sin actividad todavía.</p>;
  return (
    <ul className="tl">{items.map((a) => (
      <li key={a.id} className={`tl-${a.kind}${a.done_at ? " done" : ""}`}>
        <div className="tl-meta"><b>{KIND[a.kind] ?? a.kind}</b> · {new Date(a.created_at).toLocaleString("es-ES", { dateStyle: "short", timeStyle: "short" })}{a.due_at ? ` · para el ${new Date(a.due_at).toLocaleString("es-ES", { dateStyle: "short", timeStyle: "short" })}` : ""}</div>
        <div>{a.body}</div>
        {(a.kind === "tarea" || a.kind === "visita") && !a.done_at && (
          <form action={completeTaskAction}><input type="hidden" name="id" value={a.id} /><input type="hidden" name="back" value={back} /><button className="as-link" type="submit" style={{ padding: 0, fontSize: 13 }}>Marcar como hecha</button></form>
        )}
      </li>
    ))}</ul>
  );
}

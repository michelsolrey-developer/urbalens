"use client";
import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { ownerIncidentAction } from "../actions";

function Btns() {
  const { pending } = useFormStatus();
  return (
    <div className="ow-quote-btns">
      <button className="btn acc" type="submit" name="approved" value="1" disabled={pending}>Aprobar</button>
      <button className="btn ghost" type="submit" name="approved" value="0" disabled={pending}>Rechazar</button>
    </div>
  );
}

/** Aprobar o rechazar un presupuesto, con un comentario opcional. */
export function QuoteDecision({ token, incidentId, scope }: { token: string; incidentId: string; scope?: "cliente" }) {
  const [s, action] = useActionState(ownerIncidentAction, {});
  if (s.ok) return <p className="vb-done" role="status" style={{ margin: 0 }}><b>Gracias, lo hemos recibido.</b> Te mantendremos al tanto.</p>;
  return (
    <form action={action} className="stack" style={{ gap: 8 }}>
      <input type="hidden" name="token" value={token} /><input type="hidden" name="incident_id" value={incidentId} />{scope && <input type="hidden" name="scope" value={scope} />}
      <label className="field">Comentario (opcional)<input className="input" name="comment" maxLength={600} /></label>
      <Btns />
      {s.error && <p className="error" role="alert">{s.error}</p>}
    </form>
  );
}

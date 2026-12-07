"use client";
import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { ownerDecideAction } from "../actions";

function Go() {
  const { pending } = useFormStatus();
  return <button className="btn acc vb-go" type="submit" disabled={pending}>{pending ? "Enviando…" : "Enviar mi respuesta"}</button>;
}

/** El propietario marca con quién prefiere seguir (o que prefiere hablarlo) y deja un comentario. */
export function OwnerChoice({ token, options }: { token: string; options: { leadId: string; alias: string }[] }) {
  const [s, action] = useActionState(ownerDecideAction, {});
  if (s.ok) return <div className="vb-done" role="status"><b>Gracias, lo hemos recibido</b><p>La inmobiliaria ya tiene tu respuesta y te llamará para los siguientes pasos.</p></div>;
  return (
    <form action={action} className="vb-form">
      <input type="hidden" name="token" value={token} />
      <fieldset className="vb-day">
        <legend>¿Con quién prefieres seguir?</legend>
        <div className="ow-opts">
          {options.map((o) => <label key={o.leadId}><input type="radio" name="lead_id" value={o.leadId} required /> {o.alias}</label>)}
          <label><input type="radio" name="lead_id" value="hablar" /> Prefiero hablarlo antes</label>
        </div>
      </fieldset>
      <label className="field">Comentario para la inmobiliaria (opcional)<textarea className="input txt" name="comment" rows={3} maxLength={800} /></label>
      <Go />
      {s.error && <p className="error" role="alert">{s.error}</p>}
    </form>
  );
}

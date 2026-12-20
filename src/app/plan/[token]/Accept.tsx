"use client";
import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { acceptPlanAction } from "../actions";

function Go() {
  const { pending } = useFormStatus();
  return <button className="btn acc vb-go" type="submit" disabled={pending}>{pending ? "Guardando…" : "Acepto el plan de pagos"}</button>;
}

/** Aceptar el plan: una casilla y un botón. */
export function Accept({ token, agency }: { token: string; agency: string }) {
  const [s, action] = useActionState(acceptPlanAction, {});
  if (s.ok) return <div className="vb-done" role="status"><b>Plan aceptado</b><p>Gracias. {agency} ya lo sabe. Mientras pagues cada cuota en su fecha, solo te escribiremos unos días antes de cada una para recordártela.</p></div>;
  return (
    <form action={action} className="vb-form">
      <input type="hidden" name="token" value={token} />
      <label className="pl-agree"><input type="checkbox" name="agree" required /> Me comprometo a pagar estas cuotas junto con la renta de cada mes.</label>
      <Go />
      {s.error && <p className="error" role="alert">{s.error}</p>}
      <p className="t-13 muted" style={{ margin: 0 }}>Si no puedes con estas cuotas, no lo aceptes: llama a {agency} y buscamos otra fecha o importe.</p>
    </form>
  );
}

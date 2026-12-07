"use client";
import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { respondProposalAction } from "../actions";

function Go() {
  const { pending } = useFormStatus();
  return <button className="btn acc vb-go" type="submit" disabled={pending}>{pending ? "Enviando…" : "Enviar mi respuesta"}</button>;
}

const DONE = {
  llamar: "Te llamaremos en las próximas horas laborables.",
  encargar: "Te llamaremos para preparar el encargo y resolver tus dudas antes de firmar nada.",
  ahora_no: "Gracias por decírnoslo. Si cambias de idea, aquí estaremos.",
};

/** Respuesta del propietario: que le llamen, encargar la operación o «ahora no». */
export function Reply({ token, phone, word }: { token: string; phone: string | null; word: string }) {
  const [s, action] = useActionState(respondProposalAction, {});
  if (s.ok) return <div className="vb-done" role="status"><b>Gracias, lo hemos recibido</b><p>{DONE[s.ok]}</p></div>;
  return (
    <form action={action} className="vb-form">
      <input type="hidden" name="token" value={token} />
      <fieldset className="vb-day">
        <legend>¿Cómo quieres seguir?</legend>
        <div className="ow-opts">
          <label><input type="radio" name="kind" value="llamar" required /> Quiero que me llaméis</label>
          <label><input type="radio" name="kind" value="encargar" /> Quiero encargaros {word}</label>
          <label><input type="radio" name="kind" value="ahora_no" /> Ahora no, gracias</label>
        </div>
      </fieldset>
      <label className="field">Teléfono de contacto (opcional)<input className="input" name="phone" inputMode="tel" maxLength={20} defaultValue={phone ?? ""} autoComplete="tel" /></label>
      <label className="field">Comentario (opcional)<textarea className="input txt" name="comment" rows={3} maxLength={800} placeholder="Ej.: mejor por la tarde" /></label>
      <Go />
      {s.error && <p className="error" role="alert">{s.error}</p>}
    </form>
  );
}

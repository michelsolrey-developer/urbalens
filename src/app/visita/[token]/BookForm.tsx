"use client";
import { useActionState, useState } from "react";
import { bookAction, type BookState } from "../actions";

const fmtDay = (iso: string) => new Intl.DateTimeFormat("es-ES", { timeZone: "Europe/Madrid", weekday: "long", day: "numeric", month: "long" }).format(new Date(iso));
const fmtTime = (iso: string) => new Intl.DateTimeFormat("es-ES", { timeZone: "Europe/Madrid", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));

/** Elegir un hueco y reservar. Sin cuenta: el enlace identifica al interesado. */
export function BookForm({ token, days }: { token: string; days: { day: string; slots: string[] }[] }) {
  const [s, action, busy] = useActionState<BookState, FormData>(bookAction, {});
  const [pick, setPick] = useState<string | null>(null);
  if (s.at) return <div className="vb-done" role="status"><b>Visita reservada</b><p>{fmtDay(s.at)}, a las {fmtTime(s.at)}. La inmobiliaria la tiene ya en su agenda.</p></div>;
  return (
    <form action={action} className="vb-form">
      <input type="hidden" name="token" value={token} />
      <input type="hidden" name="at" value={pick ?? ""} />
      {days.map((d) => (
        <fieldset key={d.day} className="vb-day">
          <legend>{fmtDay(d.slots[0])}</legend>
          <div className="vb-slots">{d.slots.map((x) => <button key={x} type="button" className={pick === x ? "on" : undefined} aria-pressed={pick === x} onClick={() => setPick(x)}>{fmtTime(x)}</button>)}</div>
        </fieldset>
      ))}
      {s.error && <p className="error" role="alert">{s.error}</p>}
      <button className="btn acc vb-go" type="submit" disabled={!pick || busy}>{busy ? "Reservando…" : pick ? `Reservar ${fmtDay(pick)} a las ${fmtTime(pick)}` : "Elige un hueco"}</button>
    </form>
  );
}

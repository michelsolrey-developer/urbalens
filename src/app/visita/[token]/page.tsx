import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { linkContext, slotsFor } from "@/lib/agency/visits";
import { BookForm } from "./BookForm";
import { cancelVisitAction } from "../actions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Reservar visita", robots: { index: false } };

const fmt = (iso: string) => new Intl.DateTimeFormat("es-ES", { timeZone: "Europe/Madrid", weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));

/** Página pública para que el interesado elija la hora de su visita (enlace que envía el agente). */
export default async function VisitPage({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ hecho?: string }> }) {
  const { token } = await params;
  const { hecho } = await searchParams;
  const ctx = await linkContext(token);
  if (!ctx) notFound();
  const days = !ctx.expired && !ctx.booked ? await slotsFor(ctx.agency_id, ctx.asset_id) : [];
  const where = ctx.asset?.title || ctx.asset?.address || "el inmueble";
  return (
    <main className="vb">
      <header className="vb-head" style={{ borderColor: ctx.agency?.brand_color ?? undefined }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {ctx.agency?.logo_url ? <img src={ctx.agency.logo_url} alt={ctx.agency.name} /> : <b>{ctx.agency?.name}</b>}
      </header>
      <section className="vb-card">
        <h1>{ctx.booked ? `Tu visita a ${where}` : `Elige cuándo visitar ${where}`}</h1>
        {ctx.contactName && <p className="vb-sub">Hola, {ctx.contactName.split(" ")[0]}. Estos son los huecos libres de {ctx.agency?.name}.</p>}
        {!ctx.booked && hecho === "cancelar" && <p className="vb-note" role="status">Visita cancelada. El hueco queda libre. Si quieres, elige otra hora.</p>}
        {!ctx.booked && hecho === "cambiar" && <p className="vb-note" role="status">Hemos liberado tu hora anterior. Elige la nueva.</p>}
        {ctx.booked ? <div className="vb-done"><b>Ya tienes tu visita</b><p>{fmt(ctx.booked)}.</p>
            <form action={cancelVisitAction} className="vb-manage">
              <input type="hidden" name="token" value={token} />
              <button className="btn" name="hecho" value="cambiar">Cambiar la hora</button>
              <button className="btn ghost" name="hecho" value="cancelar">Cancelar visita</button>
            </form>
          </div>
          : ctx.expired ? <p className="error">Este enlace ha caducado. Pide uno nuevo a la inmobiliaria.</p>
          : days.length ? <BookForm token={token} days={days} />
          : <p className="vb-sub">Ahora mismo no hay huecos libres. La inmobiliaria te propondrá otro día.</p>}
      </section>
      <p className="vb-foot">Reserva gestionada con Urbalens para {ctx.agency?.name}. Tus datos solo los usa la inmobiliaria para esta visita.</p>
    </main>
  );
}

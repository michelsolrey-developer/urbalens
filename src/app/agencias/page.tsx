import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Para inmobiliarias" };

export default function AgenciesPage() {
  return (
    <div className="wrap">
      <section className="hero">
        <div className="eyebrow">Para inmobiliarias · add-on de tu CRM</div>
        <h1>Tu cartera, <em>con información verificada.</em></h1>
        <p>Importamos tus inmuebles desde el feed de tu CRM y mantenemos el expediente de cada uno: documentos leídos, alertas de caducidad, cumplimiento de renta e informes con tu marca. Estamos abriendo un piloto con agencias de Barcelona.</p>
      </section>
      <div className="grid3" style={{ paddingBottom: 40 }}>
        <div className="card"><div className="eyebrow">Expediente</div><h3>Todo el inmueble en un sitio.</h3><p>Nota simple, cédula, certificado energético, ITE, IBI y actas, leídos y cruzados con Catastro.</p></div>
        <div className="card"><div className="eyebrow">Alertas</div><h3>Nada caduca sin avisar.</h3><p>Cédulas, certificados e ITE con fecha. Te avisamos antes de que se caiga una firma.</p></div>
        <div className="card"><div className="eyebrow">Informes</div><h3>Con tu marca, sin maquillaje.</h3><p>Datos verificados que no se editan, con tus comentarios firmados aparte.</p></div>
      </div>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
        <Link className="btn acc" href="/panel/alta">Crear cuenta de agencia</Link>
        <Link className="btn ghost" href="/panel">Entrar al panel</Link>
        <span className="muted" style={{ fontSize: 13 }}>Piloto gratuito para agencias de Barcelona.</span>
      </div>
    </div>
  );
}

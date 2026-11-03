import Link from "next/link";
import { SearchForm } from "@/components/SearchForm";

export default function Home() {
  return (
    <div className="wrap">
      <section className="hero">
        <div className="eyebrow">Barcelona · comprar o alquilar</div>
        <h1>Conoce dónde vas a vivir. <em>Encuentra tu lugar ideal.</em></h1>
        <p>Toda la información pública sobre barrios, edificios y pisos, ordenada y explicada. Gratis para explorar. Antes de firmar, el informe completo del piso que te interesa.</p>
        <SearchForm />
      </section>

      <div className="eyebrow">De la idea a la firma</div>
      <div className="grid3">
        <Link className="card" href="/explorar"><div className="eyebrow">01 · Gratis</div><h3>Encuentra tu zona.</h3><p>Dinos qué te importa y tu presupuesto. Te enseñamos qué barrios encajan contigo y por qué.</p></Link>
        <Link className="card" href="/alquiler"><div className="eyebrow">02 · Gratis</div><h3>¿Es legal este alquiler?</h3><p>Compara la renta con el límite de zona tensionada antes de firmar, también en contratos de temporada.</p></Link>
        <a className="card" href="#informe"><div className="eyebrow">03 · Antes de comprar</div><h3>Conoce el piso a fondo.</h3><p>El edificio, el coste de vivir diez años, lo que va a cambiar alrededor y las actas de la comunidad.</p></a>
      </div>

      <div className="card" style={{ padding: 22, marginTop: 6, display: "flex", justifyContent: "space-between", gap: 16, alignItems: "center", flexWrap: "wrap" }}>
        <div>
          <div className="eyebrow">Para inmobiliarias</div>
          <h3 style={{ fontFamily: "var(--f-display)", fontSize: 28, margin: "6px 0 4px" }}>Tu cartera, con información verificada.</h3>
          <p className="muted" style={{ margin: 0, maxWidth: "60ch" }}>Un add-on para tu CRM: expedientes de cada inmueble, alertas de caducidad e informes con tu marca.</p>
        </div>
        <Link className="btn" href="/agencias">Quiero probarlo</Link>
      </div>

      <h2 className="sec-title">Precios</h2>
      <div className="grid3" style={{ paddingBottom: 40 }}>
        <div className="card price"><div className="eyebrow">Explorar</div><div className="amt">0 €</div><ul><li>Encuentra tu zona</li><li>Comprobador de alquiler</li></ul></div>
        <div className="card price hl"><div className="eyebrow">Un piso</div><div className="amt">39 €</div><ul><li>Informe completo</li><li>Lector de actas</li><li>Español o inglés</li></ul></div>
        <div className="card price"><div className="eyebrow">Mientras buscas</div><div className="amt">29 €<span className="muted" style={{ fontSize: 14, fontFamily: "var(--f-body)" }}> /mes</span></div><ul><li>Informes ilimitados</li><li>Comparador y alertas</li></ul></div>
      </div>
    </div>
  );
}

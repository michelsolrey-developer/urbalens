import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PriceBar } from "@/components/PriceBar";
import { VisitList } from "@/components/VisitList";
import { GenProgress } from "@/components/GenProgress";
import { readableAddress } from "@/lib/report/address";

export const metadata: Metadata = { title: "Peores casos", robots: { index: false } };

/**
 * Solo en desarrollo: las piezas del informe con datos extremos (direcciones larguísimas, precios absurdos, textos
 * sin espacios, listas vacías). Se mira a 320 px tras cada cambio visual; `npm run capturas` la fotografía.
 */
const ADDRESSES = [
  "CL DE SANT JOAN DE LA SALLE I DE LA MARE DE DEU DEL ROSER 1234B Es:A Pl:SA Pt:IZ 08960 SANT JUST DESVERN (BARCELONA)",
  "PJ X 1 08001 BARCELONA",
  "AV DIAGONAL S/N Pl:-1 Pt:CE 08019 BARCELONA (BARCELONA)",
  "Calle sin formato del Catastro, 12",
];

export default function WorstCases() {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <div className="rp">
      <div className="wrap" style={{ paddingBlock: 24, display: "grid", gap: 24 }}>
        <h1 style={{ margin: 0 }}>Peores casos</h1>
        {ADDRESSES.map((raw) => {
          const a = readableAddress(raw);
          return <div key={raw} className="rp-head"><div className="rp-head-in"><h1>{a.line}</h1><p className="rp-meta">{a.place ?? "—"}</p></div></div>;
        })}
        <PriceBar bar={{ ask: 25432, ref: 1180, prev: 1100 }} lang="es" />
        <PriceBar bar={{ ask: 480, ref: 9120 }} lang="es" />
        <PriceBar bar={{ ask: 4602, ref: 4602, prev: 4602 }} lang="en" />
        <VisitList reportId="peores-casos" list="w" items={[
          { id: "a", title: "Pregunta_por_el_certificado_de_eficiencia_energetica_registrado_con_numero_completo", sub: "https://www.example.com/una/ruta/muy/larga/sin/espacios/para/romper/la/maqueta" },
          { id: "b", title: "¿?", sub: "" },
          { id: "c", title: "王小明 pregunta por la 🏠 comunidad", sub: "Nguyễn Thị Hương · Registre de Turisme de Catalunya" },
        ]} />
        <VisitList reportId="peores-casos" list="vacia" items={[]} />
        <GenProgress done={false} />
        <GenProgress done />
      </div>
    </div>
  );
}

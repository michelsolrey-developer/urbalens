import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { currentUser, getMembership } from "@/lib/agency/service";
import { getAccountType } from "@/lib/accounts";
import { AgencyForm } from "@/components/panel/Forms";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Alta de agencia", robots: { index: false } };

export default async function AltaPage() {
  const user = await currentUser();
  if (!user) redirect("/login?tipo=agencia&next=/panel/alta");
  if (await getMembership(user.id)) redirect("/panel");
  if ((await getAccountType(user.id)) === "particular") redirect("/cuenta?aviso=particular");
  return (
    <div className="wrap" style={{ paddingBottom: 48, maxWidth: 820 }}>
      <section className="hero" style={{ paddingBlock: "44px 18px" }}>
        <div className="eyebrow">Para inmobiliarias · add-on de tu CRM</div>
        <h1 style={{ fontSize: "clamp(36px,5.5vw,58px)" }}>Da de alta <em>tu agencia.</em></h1>
        <p>Tu cartera con información verificada: expediente de cada inmueble, alertas de caducidad e informes con tu marca. Empiezas con 30 días de prueba gratis, hasta 10 inmuebles. Puedes cambiar todo después.</p>
      </section>
      <AgencyForm mode="alta" />
      <p className="muted" style={{ fontSize: 13 }}>Al crear la agencia aceptas el <a href="/encargo-tratamiento" target="_blank">contrato de encargo de tratamiento</a> y la <a href="/privacidad" target="_blank">política de privacidad</a>. ¿Te han invitado a una agencia? Abre el enlace de invitación que te enviaron.</p>
    </div>
  );
}

import { getLang, getT, lredirect } from "@/i18n/server";
import Link from "@/i18n/Link";
import type { Metadata } from "next";
import { currentUser, getMembership } from "@/lib/agency/service";
import { getAccountType } from "@/lib/accounts";
import { AgencyForm } from "@/components/panel/Forms";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getLang()) === "en" ? "Register your agency" : "Alta de agencia", robots: { index: false } };
}

export default async function AltaPage() {
  const user = await currentUser();
  if (!user) return lredirect("/login?tipo=agencia&next=/panel/alta");
  if (await getMembership(user.id)) return lredirect("/panel");
  if ((await getAccountType(user.id)) === "particular") return lredirect("/cuenta?aviso=particular");
  const t = await getT();
  return (
    <div className="wrap" style={{ paddingBottom: 48, maxWidth: 820 }}>
      <section className="hero" style={{ paddingBlock: "44px 18px" }}>
        <div className="eyebrow">{t("Para inmobiliarias · add-on de tu CRM", "For agencies · works alongside your CRM")}</div>
        <h1 style={{ fontSize: "clamp(36px,5.5vw,58px)" }}>{t("Da de alta", "Register")} <em>{t("tu agencia.", "your agency.")}</em></h1>
        <p>{t("Tu cartera con información verificada: expediente de cada inmueble, alertas de caducidad e informes con tu marca. Empiezas con 30 días de prueba gratis, hasta 10 inmuebles. Puedes cambiar todo después.", "Your portfolio with verified information: a file for every property, expiry alerts and branded reports. You start with a 30-day free trial, up to 10 properties. You can change everything later.")}</p>
      </section>
      <AgencyForm mode="alta" />
      <p className="muted" style={{ fontSize: 13 }}>{t("Al crear la agencia aceptas el", "By creating the agency you accept the")} <Link href="/encargo-tratamiento" target="_blank">{t("contrato de encargo de tratamiento", "data processing agreement")}</Link> {t("y la", "and the")} <Link href="/privacidad" target="_blank">{t("política de privacidad", "privacy policy")}</Link>. {t("¿Te han invitado a una agencia? Abre el enlace de invitación que te enviaron.", "Been invited to an agency? Open the invitation link you were sent.")}</p>
    </div>
  );
}

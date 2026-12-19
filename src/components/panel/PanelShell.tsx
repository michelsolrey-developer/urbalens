import Link from "@/i18n/Link";
import type { Membership } from "@/lib/agency/service";
import { getT } from "@/i18n/server";
import { PageTitle } from "./AppChrome";

/** Cabecera de página dentro del armazón del panel (la barra lateral la pone el layout). */
export async function PanelShell({ current, title, sub, actions, back, children }: { m?: Membership; current: string; title?: string; sub?: string; actions?: React.ReactNode; back?: boolean; children: React.ReactNode }) {
  const tt = await getT();
  const TITLES: Record<string, [string, string]> = {
    "/panel/inmuebles": [tt("Inmuebles", "Properties"), tt("Tu cartera con el estado de cada expediente.", "Your portfolio with the status of every file.")],
    "/panel/inmuebles/nuevo": [tt("Añadir inmueble", "Add property"), tt("Con la dirección o la referencia catastral generamos el informe y abrimos su expediente.", "From the address or cadastral reference we generate the report and open its file.")],
    "/panel/importar": [tt("Importar del CRM", "Import from CRM"), ""],
    "/panel/equipo": [tt("Equipo", "Team"), tt("Quién tiene acceso a la agencia y qué puede hacer cada uno.", "Who has access to the agency and what each person can do.")],
    "/panel/ajustes": [tt("Ajustes", "Settings"), tt("Portales, marca, integración con tu CRM y equipo.", "Portals, branding, CRM integration and team.")],
    "/panel/ajustes/marca": [tt("Marca e integración", "Brand and integration"), tt("Cómo se ve tu agencia en los informes y cómo se conecta tu CRM.", "How your agency looks in reports and how your CRM connects.")],
    "/panel/nuevo": [tt("Nuevo", "New"), tt("Escribe o dicta lo que te acaban de contar y Urbalens crea el contacto, el inmueble, la oportunidad y la visita.", "Type or dictate what you've just been told and Urbalens creates the contact, property, opportunity and visit.")],
    "/panel/avisos": [tt("Avisos", "Alerts"), tt("Lo que necesita tu atención en la cartera, por días.", "What needs your attention in the portfolio, by day.")],
    "/panel/ajustes/avisos": [tt("Ajustes de avisos", "Alert settings"), tt("Qué avisos recibes, de qué inmuebles y en qué dispositivos.", "Which alerts you get, for which properties and on which devices.")],
    "/panel/ajustes/reglas": [tt("Reglas de la IA", "AI rules"), tt("Quién decide cada cosa: la IA sola, con tu aprobación o siempre una persona.", "Who decides what: the AI alone, with your approval, or always a person.")],
    "/panel/ajustes/correo": [tt("Correo de la agencia", "Agency email"), ""],
    "/panel/ajustes/portales": [tt("Portales", "Portals"), tt("Conecta cada portal una vez y publica tus inmuebles desde «Inmuebles».", "Connect each portal once and publish your properties from «Properties».")],
  };
  const [t, s] = TITLES[current] ?? ["", ""];
  return (
    <>
      {back && <p className="no-print" style={{ margin: "0 0 8px" }}><Link href="/panel/ajustes">← {tt("Ajustes", "Settings")}</Link></p>}
      {(title ?? t) && <PageTitle title={title ?? t} sub={sub ?? s} actions={actions} />}
      {children}
    </>
  );
}

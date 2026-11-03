import type { Membership } from "@/lib/agency/service";
import { PageTitle } from "./AppChrome";

const TITLES: Record<string, [string, string]> = {
  "/panel/inmuebles": ["Inmuebles", "Tu cartera con el estado de cada expediente."],
  "/panel/inmuebles/nuevo": ["Añadir inmueble", "Con la dirección o la referencia catastral generamos el informe y abrimos su expediente."],
  "/panel/importar": ["Importar del CRM", ""],
  "/panel/equipo": ["Equipo", "Agentes con acceso a la cartera de la agencia."],
  "/panel/ajustes": ["Marca e integración", "Cómo se ve tu agencia en los informes y cómo se conecta tu CRM."],
};

/** Cabecera de página dentro del armazón del panel (la barra lateral la pone el layout). */
export function PanelShell({ current, title, sub, actions, children }: { m?: Membership; current: string; title?: string; sub?: string; actions?: React.ReactNode; children: React.ReactNode }) {
  const [t, s] = TITLES[current] ?? ["", ""];
  return (
    <>
      {(title ?? t) && <PageTitle title={title ?? t} sub={sub ?? s} actions={actions} />}
      {children}
    </>
  );
}

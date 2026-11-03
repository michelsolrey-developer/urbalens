import type { Metadata } from "next";
import Link from "next/link";
import { requireMembership } from "@/lib/agency/service";
import { createAdminClient } from "@/lib/supabase/admin";
import { ContactsImportForm, FeedForm } from "@/components/panel/CrmForms";
import { PanelShell } from "@/components/panel/PanelShell";
import { ImportForm } from "@/components/panel/Forms";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Importar del CRM", robots: { index: false } };

export default async function ImportPage() {
  const m = await requireMembership("/panel/importar");
  const { data: ag } = await createAdminClient().from("agencies").select("feed_url, feed_synced_at, feed_error").eq("id", m.agency.id).single();
  return (
    <PanelShell m={m} current="/panel/importar">
      <div style={{ maxWidth: 900 }} className="stack">
        <p className="lead" style={{ margin: 0 }}>Exporta tu cartera desde el CRM (Inmovilla, Witei, Mobilia, Idealista Tools, una hoja de cálculo…) en CSV. Reconocemos las columnas en castellano, catalán o inglés.</p>
        <p className="muted" style={{ margin: 0, fontSize: 13.5 }}>Basta con <b>dirección</b> o <b>referencia catastral</b>. Opcionales: referencia del CRM, planta, puerta, operación, precio y m². Para sincronizar de forma automática, conecta el feed XML de tu CRM o usa la <Link href="/panel/ajustes#api">API</Link> (inmuebles, contactos y oportunidades).</p>
        <FeedForm url={ag?.feed_url ?? null} syncedAt={ag?.feed_synced_at ?? null} error={ag?.feed_error ?? null} />
        <h2 style={{ fontFamily: "var(--f-display)", margin: "8px 0 0" }}>Inmuebles por CSV</h2>
        <ImportForm />
        <ContactsImportForm />
      </div>
    </PanelShell>
  );
}

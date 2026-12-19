import type { Metadata } from "next";
import { requireMembership } from "@/lib/agency/service";
import { getPrefs } from "@/lib/agency/notify";
import { vapidKeys } from "@/lib/push";
import { emailEnabled } from "@/lib/email";
import { PanelShell } from "@/components/panel/PanelShell";
import { NotifPrefsForm, PushDevice } from "@/components/panel/NotificationSettings";
import { getLang } from "@/i18n/server";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getLang()) === "en" ? "Alert settings" : "Ajustes de avisos", robots: { index: false } };
}

/** Ajustes · Avisos: este dispositivo y qué avisos recibe cada persona. */
export default async function AlertSettingsPage() {
  const m = await requireMembership("/panel/ajustes/avisos");
  const prefs = await getPrefs(m.userId, m.role);
  // Sin clave del servidor, solo se apaga la parte de este dispositivo; el resto de la página sigue funcionando.
  let publicKey: string | null = null;
  try { publicKey = vapidKeys().publicKey; } catch { publicKey = null; }
  return (
    <PanelShell m={m} current="/panel/ajustes/avisos" back>
      <div className="two">
        <NotifPrefsForm prefs={prefs} emailReady={emailEnabled()} />
        <PushDevice publicKey={publicKey} />
      </div>
    </PanelShell>
  );
}

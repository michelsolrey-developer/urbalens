import type { Metadata } from "next";
import Link from "next/link";
import { requireBackoffice } from "@/lib/backoffice/server";
import { BoNav } from "@/components/backoffice/BoNav";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: { default: "Backoffice", template: "%s · Backoffice" }, robots: { index: false, follow: false } };

/** Backoffice de Urbalens: solo para usuarios con el rol «superadmin» (tabla platform_roles). */
export default async function BackofficeLayout({ children }: { children: React.ReactNode }) {
  const user = await requireBackoffice();
  return (
    <div className="bo">
      <header className="bo-top">
        <div className="bo-top-in">
          <Link href="/backoffice" className="bo-brand"><span className="mark">Urbalens<span>.</span></span><span className="chip">Backoffice</span></Link>
          <BoNav />
          <span className="bo-who muted t-13">{user.email}</span>
          <Link href="/panel" className="btn ghost sm">Ir al panel</Link>
        </div>
      </header>
      <main className="bo-main app-content">{children}</main>
    </div>
  );
}

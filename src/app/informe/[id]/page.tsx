import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { ReportView } from "@/components/ReportView";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Informe", robots: { index: false } };

const UUID = /^[0-9a-f-]{36}$/i;

export default async function ReportPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const db = createAdminClient();
  const { data: r } = await db
    .from("reports")
    .select("id, kind, input, summary, sections, created_at, properties(ref_catastral, address, year_built, built_m2, use, floor, door)")
    .eq("id", id)
    .maybeSingle();
  if (!r) notFound();
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  return <ReportView r={r} signedIn={!!user} />;
}

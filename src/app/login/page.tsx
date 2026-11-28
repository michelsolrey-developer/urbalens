"use client";
import Link from "@/i18n/Link";
import { useState, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { useLang, useT } from "@/i18n/client";
import { localize } from "@/i18n/core";

type Tipo = "particular" | "agencia";

function LoginForm() {
  const t = useT();
  const lang = useLang();
  const params = useSearchParams();
  const [tipo, setTipo] = useState<Tipo>(params.get("tipo") === "agencia" ? "agencia" : "particular");
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [msg, setMsg] = useState("");
  const COPY: Record<Tipo, { eyebrow: string; title: string; text: string; next: string }> = {
    particular: { eyebrow: t("Particulares", "Individuals"), title: t("Entra en tu cuenta.", "Log in to your account."), text: t("Crea informes de los pisos que vas a visitar, descárgalos en PDF y pregunta al asistente. La cuenta de prueba es gratis e incluye 3 informes completos.", "Create reports on the flats you're going to view, download them as PDFs and ask the assistant. The trial account is free and includes 3 full reports."), next: "/cuenta" },
    agencia: { eyebrow: t("Inmobiliarias", "Agencies"), title: t("Acceso para agencias.", "Agency login."), text: t("La plataforma de gestión de tu cartera: expedientes, alertas, asistente de IA e informes con tu marca. 30 días de prueba gratis.", "The platform for managing your portfolio: property files, alerts, AI assistant and branded reports. 30-day free trial."), next: "/panel" },
  };
  const c = COPY[tipo];

  async function send(e: React.FormEvent) {
    e.preventDefault();
    setState("sending");
    const next = localize(params.get("next") ?? c.next, lang);
    // Volver al mismo sitio desde el que se pidió el enlace (vercel.app, preview o dominio propio).
    const site = window.location.origin;
    const { error } = await createClient().auth.signInWithOtp({ email, options: { emailRedirectTo: `${site}/auth/callback?tipo=${tipo}&next=${encodeURIComponent(next)}` } });
    if (error) { setState("error"); setMsg(error.message); } else setState("sent");
  }

  return (
    <>
      <section className="hero" style={{ paddingBlock: "44px 22px" }}>
        <div className="login-tabs" role="tablist" aria-label={t("Tipo de cuenta", "Account type")}>
          {(["particular", "agencia"] as const).map((k) => <button key={k} type="button" role="tab" aria-selected={tipo === k} onClick={() => { setTipo(k); setState("idle"); }}>{k === "particular" ? t("Particular", "Individual") : t("Agencia", "Agency")}</button>)}
        </div>
        <div className="eyebrow" style={{ marginTop: 18 }}>{c.eyebrow} · {t("sin contraseña", "no password")}</div>
        <h1 style={{ fontSize: "clamp(36px,5.5vw,56px)" }}>{c.title}</h1>
        <p>{c.text}</p>
      </section>
      <form onSubmit={send} className="card" style={{ padding: 22, display: "grid", gap: 12, maxWidth: 440 }}>
        <label className="field" htmlFor="email">{t("Tu email", "Your email")}<input id="email" className="input" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" /></label>
        <button className="btn acc" type="submit" disabled={state === "sending"}>{state === "sending" ? t("Enviando…", "Sending…") : t("Enviarme el enlace", "Email me the link")}</button>
        {state === "sent" && <p style={{ margin: 0 }}>{t(`Te hemos enviado un enlace a ${email}. Ábrelo en este dispositivo.`, `We've sent a link to ${email}. Open it on this device.`)}</p>}
        {state === "error" && <p className="error" role="alert">{t("No se ha podido enviar:", "Couldn't send it:")} {msg}</p>}
        <p className="muted" style={{ margin: 0, fontSize: 13 }}>{t("Al entrar aceptas la", "By logging in you accept the")} <Link href="/privacidad">{t("política de privacidad", "privacy policy")}</Link>. {tipo === "particular"
          ? t("Cada email es de un solo tipo de cuenta. Si ya eres agencia con este email, usa otro para tu cuenta personal.", "Each email belongs to a single account type. If you already use this email as an agency, use another one for your personal account.")
          : t("Cada email es de un solo tipo de cuenta. Si ya eres particular con este email, usa otro para la agencia.", "Each email belongs to a single account type. If you already use this email as an individual, use another one for the agency.")}</p>
      </form>
      <p className="muted" style={{ fontSize: 13, marginTop: 14 }}>{tipo === "agencia" ? t("¿Te han invitado a una agencia? Abre el enlace de la invitación.", "Been invited to an agency? Open the link in the invitation.") : <>{t("¿Eres una inmobiliaria?", "Are you an agency?")} <Link href="/agencias">{t("Conoce la plataforma", "Discover the platform")}</Link>.</>}</p>
    </>
  );
}

export default function LoginPage() {
  return (
    <div className="wrap" style={{ paddingBottom: 48 }}>
      <Suspense><LoginForm /></Suspense>
    </div>
  );
}

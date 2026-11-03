"use client";
import Link from "next/link";
import { useState, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

type Tipo = "particular" | "agencia";

const COPY: Record<Tipo, { eyebrow: string; title: string; text: string; next: string }> = {
  particular: { eyebrow: "Particulares", title: "Entra en tu cuenta.", text: "Crea informes de los pisos que vas a visitar, descárgalos en PDF y pregunta al asistente. La cuenta de prueba es gratis e incluye 3 informes completos.", next: "/cuenta" },
  agencia: { eyebrow: "Inmobiliarias", title: "Acceso para agencias.", text: "La plataforma de gestión de tu cartera: expedientes, alertas, asistente de IA e informes con tu marca. 30 días de prueba gratis.", next: "/panel" },
};

function LoginForm() {
  const params = useSearchParams();
  const [tipo, setTipo] = useState<Tipo>(params.get("tipo") === "agencia" ? "agencia" : "particular");
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [msg, setMsg] = useState("");
  const c = COPY[tipo];

  async function send(e: React.FormEvent) {
    e.preventDefault();
    setState("sending");
    const next = params.get("next") ?? c.next;
    // Volver al mismo sitio desde el que se pidió el enlace (vercel.app, preview o dominio propio).
    const site = window.location.origin;
    const { error } = await createClient().auth.signInWithOtp({ email, options: { emailRedirectTo: `${site}/auth/callback?tipo=${tipo}&next=${encodeURIComponent(next)}` } });
    if (error) { setState("error"); setMsg(error.message); } else setState("sent");
  }

  return (
    <>
      <section className="hero" style={{ paddingBlock: "44px 22px" }}>
        <div className="login-tabs" role="tablist" aria-label="Tipo de cuenta">
          {(["particular", "agencia"] as const).map((t) => <button key={t} type="button" role="tab" aria-selected={tipo === t} onClick={() => { setTipo(t); setState("idle"); }}>{t === "particular" ? "Particular" : "Agencia"}</button>)}
        </div>
        <div className="eyebrow" style={{ marginTop: 18 }}>{c.eyebrow} · sin contraseña</div>
        <h1 style={{ fontSize: "clamp(36px,5.5vw,56px)" }}>{c.title}</h1>
        <p>{c.text}</p>
      </section>
      <form onSubmit={send} className="card" style={{ padding: 22, display: "grid", gap: 12, maxWidth: 440 }}>
        <label className="field" htmlFor="email">Tu email<input id="email" className="input" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" /></label>
        <button className="btn acc" type="submit" disabled={state === "sending"}>{state === "sending" ? "Enviando…" : "Enviarme el enlace"}</button>
        {state === "sent" && <p style={{ margin: 0 }}>Te hemos enviado un enlace a {email}. Ábrelo en este dispositivo.</p>}
        {state === "error" && <p className="error" role="alert">No se ha podido enviar: {msg}</p>}
        <p className="muted" style={{ margin: 0, fontSize: 12.5 }}>Al entrar aceptas la <a href="/privacidad">política de privacidad</a>. Cada email es de un solo tipo de cuenta. Si ya eres {tipo === "particular" ? "agencia" : "particular"} con este email, usa otro para {tipo === "particular" ? "tu cuenta personal" : "la agencia"}.</p>
      </form>
      <p className="muted" style={{ fontSize: 13, marginTop: 14 }}>{tipo === "agencia" ? <>¿Te han invitado a una agencia? Abre el enlace de la invitación.</> : <>¿Eres una inmobiliaria? <Link href="/agencias">Conoce la plataforma</Link>.</>}</p>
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

"use client";
import Link from "@/i18n/Link";
import { useEffect, useRef, useState, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { useLang, useT } from "@/i18n/client";
import { localize } from "@/i18n/core";
import { authErrorText, LINK_ERRORS, MIN_PASSWORD, passwordProblem } from "@/lib/auth-core";
import { PasswordField } from "@/components/PasswordField";

type Tipo = "particular" | "agencia";
type Mode = "entrar" | "crear" | "olvido";
type Sent = null | "enlace" | "confirmar" | "clave";

function LoginForm() {
  const t = useT();
  const lang = useLang();
  const params = useSearchParams();
  const [tipo, setTipo] = useState<Tipo>(params.get("tipo") === "agencia" ? "agencia" : "particular");
  const [mode, setMode] = useState<Mode>("entrar");
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const [busy, setBusy] = useState<null | "clave" | "enlace">(null);
  const [sent, setSent] = useState<Sent>(null);
  const [err, setErr] = useState<string | null>(() => {
    const e = params.get("error");
    return e && LINK_ERRORS[e] ? LINK_ERRORS[e][lang] : null;
  });
  const emailRef = useRef<HTMLInputElement>(null);
  const first = useRef(true);
  // Al cambiar de modo, el foco va al email (no al cargar la página: el usuario aún está leyendo).
  useEffect(() => { if (first.current) { first.current = false; return; } emailRef.current?.focus(); }, [mode]);

  const COPY: Record<Tipo, { eyebrow: string; title: string; text: string; next: string }> = {
    particular: { eyebrow: t("Particulares", "Individuals"), title: t("Entra en tu cuenta.", "Log in to your account."), text: t("Crea informes de los pisos que vas a visitar, descárgalos en PDF y pregunta al asistente. La cuenta de prueba es gratis e incluye 3 informes completos.", "Create reports on the flats you're going to view, download them as PDFs and ask the assistant. The trial account is free and includes 3 full reports."), next: "/cuenta" },
    agencia: { eyebrow: t("Inmobiliarias", "Agencies"), title: t("Acceso para agencias.", "Agency login."), text: t("La plataforma de gestión de tu cartera: expedientes, alertas, asistente de IA e informes con tu marca. 30 días de prueba gratis.", "The platform for managing your portfolio: property files, alerts, AI assistant and branded reports. 30-day free trial."), next: "/panel" },
  };
  const c = COPY[tipo];
  const POINTS: Record<Tipo, string[]> = {
    particular: [
      t("Datos oficiales de cada piso, con la fuente al lado.", "Official data for each flat, with its source alongside."),
      t("Lista de lo que debes revisar en la visita.", "A checklist of what to look at on the viewing."),
      t("Tus informes guardados y en PDF cuando quieras.", "Your reports saved, and as a PDF whenever you want."),
    ],
    agencia: [
      t("Expedientes, casos y órdenes de trabajo en un solo sitio.", "Property files, cases and work orders in one place."),
      t("Avisos cuando cambia algo en la cartera.", "Alerts when something changes in your portfolio."),
      t("Asistente de IA que prepara y tú confirmas.", "An AI assistant that prepares, and you confirm."),
    ],
  };
  const next = localize(params.get("next") ?? c.next, lang);
  // Volver al mismo sitio desde el que se entra (vercel.app, preview o dominio propio).
  const back = (extra = "") => `${window.location.origin}/auth/callback?tipo=${tipo}&next=${encodeURIComponent(next)}${extra}`;

  function needEmail(): boolean {
    if (/^\S+@\S+\.\S+$/.test(email.trim())) return true;
    setErr(t("Escribe tu email para continuar.", "Enter your email to continue."));
    emailRef.current?.focus();
    return false;
  }

  // Si el cliente de acceso no arranca (configuración ausente), se dice en la pantalla en vez de fallar en silencio.
  function client() {
    try {
      return createClient();
    } catch {
      setErr(t("El acceso no está disponible ahora mismo. Inténtalo en unos minutos.", "Login is unavailable right now. Try again in a few minutes."));
      return null;
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    if (!needEmail()) return;
    const mail = email.trim();
    if (mode === "crear") {
      const bad = passwordProblem(pw);
      if (bad) return setErr(bad[lang]);
    } else if (mode === "entrar" && !pw) {
      return setErr(t("Escribe tu contraseña, o entra con un enlace por email.", "Enter your password, or log in with an email link."));
    }
    const sb = client();
    if (!sb) return;
    if (mode === "olvido") {
      setBusy("clave");
      const { error } = await sb.auth.resetPasswordForEmail(mail, { redirectTo: back("&paso=clave") });
      setBusy(null);
      return error ? setErr(authErrorText(error.message)[lang]) : setSent("clave");
    }
    if (mode === "crear") {
      setBusy("clave");
      const { data, error } = await sb.auth.signUp({ email: mail, password: pw, options: { emailRedirectTo: back() } });
      if (error) { setBusy(null); return setErr(authErrorText(error.message)[lang]); }
      // Con la confirmación de email activada, Supabase no dice si el email ya existía: lo delata la lista vacía de identidades.
      if (data.user && !data.user.identities?.length) { setBusy(null); return setErr(authErrorText("already registered")[lang]); }
      if (data.session) return window.location.assign(back());
      setBusy(null);
      return setSent("confirmar");
    }
    setBusy("clave");
    const { error } = await sb.auth.signInWithPassword({ email: mail, password: pw });
    if (error) { setBusy(null); return setErr(authErrorText(error.message)[lang]); }
    window.location.assign(back());
  }

  async function magicLink() {
    setErr(null);
    if (!needEmail()) return;
    const sb = client();
    if (!sb) return;
    setBusy("enlace");
    const { error } = await sb.auth.signInWithOtp({ email: email.trim(), options: { emailRedirectTo: back() } });
    setBusy(null);
    return error ? setErr(authErrorText(error.message)[lang]) : setSent("enlace");
  }

  const go = (m: Mode) => { setMode(m); setErr(null); setSent(null); setPw(""); };
  const SENT: Record<Exclude<Sent, null>, { title: string; text: string }> = {
    enlace: { title: t("Revisa tu correo.", "Check your email."), text: t(`Te hemos enviado un enlace a ${email.trim()}. Ábrelo en este mismo navegador para entrar.`, `We've sent a link to ${email.trim()}. Open it in this same browser to log in.`) },
    confirmar: { title: t("Confirma tu email.", "Confirm your email."), text: t(`Te hemos enviado un enlace a ${email.trim()} para activar la cuenta. Ábrelo en este mismo navegador.`, `We've sent a link to ${email.trim()} to activate your account. Open it in this same browser.`) },
    clave: { title: t("Revisa tu correo.", "Check your email."), text: t(`Si hay una cuenta con ${email.trim()}, te llegará un enlace para elegir una contraseña nueva. Ábrelo en este mismo navegador.`, `If there's an account for ${email.trim()}, you'll get a link to choose a new password. Open it in this same browser.`) },
  };
  const primary = mode === "crear" ? t("Crear cuenta", "Create account") : mode === "olvido" ? t("Enviarme el enlace", "Send me the link") : t("Entrar", "Log in");
  const heading = mode === "crear" ? t("Crea tu cuenta", "Create your account") : mode === "olvido" ? t("Recupera tu contraseña", "Reset your password") : t("Entra con tu email", "Log in with your email");

  return (
    <div className="login-grid">
      <section className="hero login-head">
        <div className="login-tabs" role="tablist" aria-label={t("Tipo de cuenta", "Account type")}>
          {(["particular", "agencia"] as const).map((k) => <button key={k} type="button" role="tab" aria-selected={tipo === k} onClick={() => { setTipo(k); setSent(null); setErr(null); }}>{k === "particular" ? t("Particular", "Individual") : t("Agencia", "Agency")}</button>)}
        </div>
        <div className="eyebrow" style={{ marginTop: 18 }}>{c.eyebrow}</div>
        <h1>{c.title}</h1>
        <p>{c.text}</p>
        <ul className="login-points">
          {POINTS[tipo].map((x) => <li key={x}>{x}</li>)}
        </ul>
      </section>
      <div className="login-side">

      {sent ? (
        <section className="card login-card" role="status">
          <h2 className="login-card-title">{SENT[sent].title}</h2>
          <p style={{ margin: 0 }}>{SENT[sent].text}</p>
          <p className="muted t-13" style={{ margin: 0 }}>{t("¿No te llega? Mira en la carpeta de spam o espera un minuto y vuelve a pedirlo.", "Not arriving? Check your spam folder, or wait a minute and ask again.")}</p>
          <button type="button" className="btn ghost login-main" onClick={() => go("entrar")}>{t("Volver", "Back")}</button>
        </section>
      ) : (
        <form onSubmit={submit} className="card login-card" noValidate aria-labelledby="login-form-title">
          <h2 id="login-form-title" className="login-card-title">{heading}</h2>
          <div className="field">
            <label htmlFor="email">{t("Email", "Email")}</label>
            <input ref={emailRef} id="email" className="input" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" inputMode="email" autoCapitalize="none" spellCheck={false} />
          </div>
          {mode !== "olvido" && (
            <PasswordField id="password" label={t("Contraseña", "Password")} value={pw} onChange={setPw} required={mode === "crear"}
              autoComplete={mode === "crear" ? "new-password" : "current-password"}
              hint={mode === "crear" ? t(`Al menos ${MIN_PASSWORD} caracteres.`, `At least ${MIN_PASSWORD} characters.`) : undefined} />
          )}
          {mode === "entrar" && <button type="button" className="login-link login-forgot" onClick={() => go("olvido")}>{t("¿Has olvidado la contraseña?", "Forgot your password?")}</button>}
          {err && <p className="error login-error" role="alert">{err}</p>}
          <button className="btn acc login-main" type="submit" disabled={!!busy}>{busy === "clave" ? t("Un momento…", "One moment…") : primary}</button>
          {mode === "entrar" && (
            <>
              <div className="login-or" aria-hidden="true"><span>{t("o", "or")}</span></div>
              <button type="button" className="btn ghost login-main" onClick={magicLink} disabled={!!busy}>{busy === "enlace" ? t("Enviando…", "Sending…") : t("Recibir un enlace por email", "Email me a login link")}</button>
            </>
          )}
          <p className="login-switch">
            {mode === "entrar"
              ? <>{t("¿Aún no tienes cuenta?", "Don't have an account yet?")} <button type="button" className="login-link" onClick={() => go("crear")}>{t("Crear cuenta", "Create account")}</button></>
              : <>{mode === "crear" ? t("¿Ya tienes cuenta?", "Already have an account?") : t("¿La recuerdas?", "Remember it?")} <button type="button" className="login-link" onClick={() => go("entrar")}>{t("Entrar", "Log in")}</button></>}
          </p>
          <p className="muted login-legal">{t("Al entrar aceptas la", "By logging in you accept the")} <Link href="/privacidad">{t("política de privacidad", "privacy policy")}</Link>. {tipo === "particular"
            ? t("Cada email es de un solo tipo de cuenta. Si ya eres agencia con este email, usa otro para tu cuenta personal.", "Each email belongs to a single account type. If you already use this email as an agency, use another one for your personal account.")
            : t("Cada email es de un solo tipo de cuenta. Si ya eres particular con este email, usa otro para la agencia.", "Each email belongs to a single account type. If you already use this email as an individual, use another one for the agency.")}</p>
        </form>
      )}
      <p className="muted t-13" style={{ marginTop: 14 }}>{tipo === "agencia" ? t("¿Te han invitado a una agencia? Abre el enlace de la invitación.", "Been invited to an agency? Open the link in the invitation.") : <>{t("¿Eres una inmobiliaria?", "Are you an agency?")} <Link href="/agencias">{t("Conoce la plataforma", "Discover the platform")}</Link>.</>}</p>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <div className="wrap login-page">
      <Suspense><LoginForm /></Suspense>
    </div>
  );
}

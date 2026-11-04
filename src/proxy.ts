import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

const SITE = process.env.NEXT_PUBLIC_SITE_URL || "https://urbalens.com";

/**
 * 1) Idioma: /en/… se sirve con la misma página que /… y la cabecera x-lang=en. En la API, el idioma
 *    sale de la página desde la que se llama (o de la cookie ul_lang).
 * 2) Refresca la sesión de Supabase en cada petición (antes «middleware» en Next < 16).
 */
export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const isEn = pathname === "/en" || pathname.startsWith("/en/");
  const isApi = pathname.startsWith("/api/") || pathname.startsWith("/auth/");
  let lang: "es" | "en" = isEn ? "en" : "es";
  if (isApi) {
    const ref = request.headers.get("referer");
    const refPath = ref ? (() => { try { return new URL(ref).pathname; } catch { return ""; } })() : "";
    lang = refPath === "/en" || refPath.startsWith("/en/") ? "en" : refPath ? "es" : request.cookies.get("ul_lang")?.value === "en" ? "en" : "es";
  }
  const target = isEn ? (() => { const u = request.nextUrl.clone(); u.pathname = pathname.slice(3) || "/"; return u; })() : null;

  const make = () => {
    const h = new Headers(request.headers);
    h.set("x-lang", lang);
    const res = target ? NextResponse.rewrite(target, { request: { headers: h } }) : NextResponse.next({ request: { headers: h } });
    if (!isApi) {
      res.cookies.set("ul_lang", lang, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });
      const base = isEn ? pathname.slice(3) || "/" : pathname;
      res.headers.set("Link", `<${SITE}${base}>; rel="alternate"; hreflang="es", <${SITE}${base === "/" ? "/en" : `/en${base}`}>; rel="alternate"; hreflang="en"`);
    }
    return res;
  };
  let response = make();

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return response;

  const supabase = createServerClient(url, key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (toSet) => {
        toSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = make();
        toSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });
  await supabase.auth.getUser();
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|api/cron|landing/).*)"],
};

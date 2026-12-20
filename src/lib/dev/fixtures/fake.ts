/* Cliente de Supabase falso con datos de prueba (solo desarrollo, nunca en producción). Se activa con UL_FIXTURES=1;
 * el conjunto (demo | worst | empty | one) se elige con la cookie ul_fx. */
import { cookies } from "next/headers";
import { dataset } from "./data";

type Row = Record<string, unknown>;
type Filter = (r: Row) => boolean;

async function setName(): Promise<string> {
  try { return (await cookies()).get("ul_fx")?.value ?? "demo"; } catch { return "demo"; }
}

class Q implements PromiseLike<{ data: unknown; error: null; count: number | null }> {
  private filters: Filter[] = [];
  private lim: number | null = null;
  private mode: "one" | "maybe" | null = null;
  private head = false;
  private mut = false;
  constructor(private table: string) {}
  private upd = false;
  private returning = false;
  select(_cols?: string, opts?: { count?: string; head?: boolean }) { if (opts?.head) this.head = true; if (this.mut) this.returning = true; return this; }
  insert() { this.mut = true; return this; }
  update() { this.mut = true; this.upd = true; return this; }
  upsert() { this.mut = true; return this; }
  delete() { this.mut = true; return this; }
  eq(c: string, v: unknown) { this.filters.push((r) => r[c] === undefined || r[c] === v); return this; }
  neq(c: string, v: unknown) { this.filters.push((r) => r[c] !== v); return this; }
  in(c: string, vs: unknown[]) { this.filters.push((r) => r[c] === undefined || vs.includes(r[c])); return this; }
  is(c: string, v: unknown) { this.filters.push((r) => (r[c] ?? null) === v); return this; }
  not() { return this; } gte() { return this; } lte() { return this; } gt() { return this; } lt() { return this; }
  like() { return this; } ilike() { return this; } returns() { return this; } abortSignal() { return this; } or() { return this; } contains() { return this; } overlaps() { return this; } match() { return this; } filter() { return this; } textSearch() { return this; }
  order() { return this; } range() { return this; }
  limit(n: number) { this.lim = n; return this; }
  maybeSingle() { this.mode = "maybe"; return this; }
  singleRow() { this.mode = "one"; return this; }
  async run() {
    if (this.mut && !(this.upd && this.returning)) return { data: null, error: null, count: null };
    const set = dataset(await setName());
    let rows = ((set as Record<string, Row[]>)[this.table] ?? []).filter((r) => this.filters.every((f) => f(r)));
    const count = rows.length;
    if (this.lim != null) rows = rows.slice(0, this.lim);
    if (this.head) return { data: null, error: null, count };
    if (this.mode) return { data: rows[0] ?? null, error: null, count };
    return { data: rows, error: null, count };
  }
  then<A, B>(ok?: ((v: { data: unknown; error: null; count: number | null }) => A | PromiseLike<A>) | null, ko?: ((e: unknown) => B | PromiseLike<B>) | null) {
    return this.run().then(ok, ko) as PromiseLike<A | B> as Promise<A | B>;
  }
}

export function fakeClient() {
  const c = {
    from: (t: string) => { const q = new Q(t) as Q & { single: () => Q }; (q as unknown as { single: () => Q }).single = () => q.singleRow(); return q; },
    rpc: async () => ({ data: [], error: null }),
    storage: { from: () => ({ createSignedUrl: async () => ({ data: { signedUrl: "/landing/fachada.jpg" }, error: null }), createSignedUrls: async (p: string[]) => ({ data: p.map(() => ({ signedUrl: "/landing/fachada.jpg" })), error: null }), getPublicUrl: () => ({ data: { publicUrl: "/landing/fachada.jpg" } }), upload: async () => ({ data: null, error: null }), remove: async () => ({ data: null, error: null }) }) },
    auth: { getUser: async () => ({ data: { user: { id: "u1", email: "marta@inmobiliaria-ejemplo.es" } }, error: null }), admin: { getUserById: async () => ({ data: { user: { id: "u1", email: "marta@finquesgracia.es" } }, error: null }), listUsers: async () => ({ data: { users: [] }, error: null }) } },
  };
  return c as unknown as ReturnType<typeof import("@supabase/supabase-js").createClient>;
}

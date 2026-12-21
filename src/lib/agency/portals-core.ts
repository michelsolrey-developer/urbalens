/**
 * Publicación en portales: datos del anuncio que piden los portales, comprobación de lo que falta y
 * feed XML en formato Kyero V3 (lo aceptan Kyero, thinkSPAIN y muchos portales internacionales).
 * Puro: tiene tests.
 */

export const PROPERTY_TYPES = {
  piso: { es: "Piso", en: "Flat", kyero: "apartment" },
  atico: { es: "Ático", en: "Penthouse", kyero: "penthouse" },
  duplex: { es: "Dúplex", en: "Duplex", kyero: "duplex" },
  estudio: { es: "Estudio", en: "Studio", kyero: "studio" },
  casa: { es: "Casa", en: "House", kyero: "town house" },
  chalet: { es: "Chalet", en: "Detached house", kyero: "villa" },
  local: { es: "Local", en: "Commercial premises", kyero: "commercial" },
  oficina: { es: "Oficina", en: "Office", kyero: "office" },
  garaje: { es: "Garaje", en: "Garage", kyero: "garage" },
  trastero: { es: "Trastero", en: "Storage room", kyero: "storage" },
  terreno: { es: "Terreno", en: "Land", kyero: "land" },
  edificio: { es: "Edificio", en: "Building", kyero: "building" },
  habitacion: { es: "Habitación", en: "Room", kyero: "room" },
  otro: { es: "Otro", en: "Other", kyero: "property" },
} as const;
export type PropertyType = keyof typeof PROPERTY_TYPES;

export const FEATURES = {
  ascensor: { es: "Ascensor", en: "Lift" },
  terraza: { es: "Terraza", en: "Terrace" },
  balcon: { es: "Balcón", en: "Balcony" },
  exterior: { es: "Exterior", en: "Exterior" },
  aire: { es: "Aire acondicionado", en: "Air conditioning" },
  calefaccion: { es: "Calefacción", en: "Heating" },
  garaje: { es: "Plaza de garaje", en: "Parking space" },
  trastero: { es: "Trastero", en: "Storage room" },
  amueblado: { es: "Amueblado", en: "Furnished" },
  piscina: { es: "Piscina", en: "Swimming pool" },
  jardin: { es: "Jardín", en: "Garden" },
  mascotas: { es: "Admite mascotas", en: "Pets allowed" },
} as const;
export type Feature = keyof typeof FEATURES;

export const MARKET_STATUS = {
  disponible: { es: "Disponible", en: "Available" },
  reservado: { es: "Reservado", en: "Reserved" },
  vendido: { es: "Vendido", en: "Sold" },
  alquilado: { es: "Alquilado", en: "Let" },
  retirado: { es: "Retirado", en: "Withdrawn" },
} as const;
export type MarketStatus = keyof typeof MARKET_STATUS;
/** Lo que no está a la venta o en alquiler sale de los portales. */
export const OFF_MARKET: MarketStatus[] = ["vendido", "alquilado", "retirado"];

/** Código postal de una dirección («… 08012 Barcelona»). */
export function postcodeFrom(address: string | null | undefined): string | null {
  const m = /\b(0[1-9]|[1-4]\d|5[0-2])\d{3}\b/.exec(address ?? "");
  return m ? m[0] : null;
}

/** Tipo probable con lo que ya sabemos (planta y uso de Catastro). La persona lo confirma. */
export function suggestType(floor: string | null | undefined, catastroUse: string | null | undefined): PropertyType | null {
  const f = (floor ?? "").toLowerCase();
  const u = (catastroUse ?? "").toLowerCase();
  if (/^(at|ático|atico|sat|sobreático|sobreatico)/.test(f)) return "atico";
  if (/oficina/.test(u)) return "oficina";
  if (/comercial/.test(u)) return "local";
  if (/aparcamiento|estacionamiento|almac/.test(u)) return "garaje";
  if (/residencial|vivienda/.test(u)) return "piso";
  return null;
}

export type PortalAsset = {
  id: string; external_ref: string | null; title: string | null; address: string | null; operation: string | null;
  price: number | null; m2: number | null; floor: string | null; property_type: PropertyType | null; bedrooms: number | null; bathrooms: number | null;
  postcode: string | null; features: string[]; market_status: MarketStatus; publish_portals: boolean; updated_at: string; portals?: string[] | null;
  listing: { approved_at?: string | null; es?: { title?: string; description?: string }; ca?: { title?: string; description?: string }; en?: { title?: string; description?: string } } | null;
};
export type PortalPlace = { town: string | null; province: string | null; area: string | null; lat: number | null; lon: number | null; builtM2: number | null; energy: string | null };
export type PortalPhoto = { id: string; title: string | null };

const NO_ROOMS: PropertyType[] = ["local", "oficina", "garaje", "trastero", "terreno", "edificio"];

/** Lo que falta para que un inmueble salga en los portales (vacío = listo). */
export function portalMissing(a: PortalAsset, photos: number): string[] {
  const out: string[] = [];
  if (!a.listing?.approved_at) out.push("Anuncio aprobado");
  if (!a.listing?.es?.description) out.push("Descripción del anuncio");
  if (!a.price || a.price <= 0) out.push("Precio");
  if (!a.property_type) out.push("Tipo de inmueble");
  if (a.property_type && !NO_ROOMS.includes(a.property_type)) {
    if (a.bedrooms == null) out.push("Habitaciones");
    if (a.bathrooms == null) out.push("Baños");
  }
  if (!photos) out.push("Al menos una foto");
  if (OFF_MARKET.includes(a.market_status)) out.push(`Estado comercial: ${MARKET_STATUS[a.market_status].es.toLowerCase()}`);
  return out;
}

const esc = (s: string) => s.replace(/[<>&'"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", "'": "&apos;", '"': "&quot;" })[c]!)
  // Caracteres de control que invalidan el XML.
  .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "");
const tag = (name: string, v: string | number | null | undefined) => (v === null || v === undefined || v === "" ? "" : `<${name}>${esc(String(v))}</${name}>`);
const kyeroDate = (iso: string) => new Date(iso).toISOString().replace("T", " ").slice(0, 19);
const text = (l: { title?: string; description?: string } | undefined) => (l?.description ? [l.title, l.description].filter(Boolean).join("\n\n") : "");

/**
 * Feed XML en formato Kyero V3. Solo incluye lo que está listo (anuncio aprobado, marcado para portales
 * y con los datos que piden). Las fotos van en su orden (la portada primero) con enlaces estables.
 */
export function kyeroFeed(items: { a: PortalAsset; place: PortalPlace; photos: PortalPhoto[]; changedAt: string }[], opts: { photoUrl: (fileId: string) => string; pageUrl?: (assetId: string) => string | null }): string {
  const props = items.map(({ a, place, photos, changedAt }) => {
    const t = a.property_type ? PROPERTY_TYPES[a.property_type].kyero : "property";
    const rent = a.operation === "alquiler" || a.operation === "alquiler_temporada";
    const built = a.m2 ?? place.builtM2;
    const desc = (["es", "ca", "en"] as const).map((l) => (text(a.listing?.[l]) ? `<${l}>${esc(text(a.listing?.[l]))}</${l}>` : "")).join("");
    const url = opts.pageUrl?.(a.id);
    const features = a.features.filter((f): f is Feature => f in FEATURES).map((f) => `<feature>${esc(FEATURES[f].en)}</feature>`).join("");
    return [
      "<property>",
      tag("id", a.id),
      tag("date", kyeroDate(changedAt)),
      tag("ref", a.external_ref || a.id.slice(0, 8).toUpperCase()),
      tag("price", Math.round(Number(a.price))),
      "<currency>EUR</currency>",
      `<price_freq>${rent ? "month" : "sale"}</price_freq>`,
      "<part_ownership>0</part_ownership>",
      "<leasehold>0</leasehold>",
      "<new_build>0</new_build>",
      tag("type", t),
      tag("town", place.town || "Barcelona"),
      tag("province", place.province || "Barcelona"),
      tag("location_detail", place.area),
      place.lat != null && place.lon != null ? `<location><latitude>${place.lat.toFixed(6)}</latitude><longitude>${place.lon.toFixed(6)}</longitude></location>` : "",
      tag("beds", a.bedrooms ?? 0),
      tag("baths", a.bathrooms ?? 0),
      `<pool>${a.features.includes("piscina") ? 1 : 0}</pool>`,
      built ? `<surface_area><built>${Math.round(Number(built))}</built></surface_area>` : "",
      place.energy ? `<energy_rating><consumption>${esc(place.energy)}</consumption></energy_rating>` : "",
      url ? `<url><es>${esc(url)}</es></url>` : "",
      desc ? `<desc>${desc}</desc>` : "",
      features ? `<features>${features}</features>` : "",
      photos.length ? `<images>${photos.slice(0, 50).map((p, i) => `<image id="${i + 1}"><url>${esc(opts.photoUrl(p.id))}</url></image>`).join("")}</images>` : "",
      "</property>",
    ].filter(Boolean).join("");
  });
  return `<?xml version="1.0" encoding="UTF-8"?>\n<root><kyero><feed_version>3</feed_version></kyero>${props.join("\n")}</root>\n`;
}

/** Portales y cómo se conectan hoy («feed»: la agencia da la URL; «api»: la agencia guarda sus claves). */
export const PORTALS = {
  fotocasa: { name: "Fotocasa · habitaclia · Milanuncios", short: "Fotocasa", how: "api", ready: false },
  pisoscom: { name: "pisos.com", short: "pisos.com", how: "api", ready: false },
  yaencontre: { name: "Yaencontre", short: "Yaencontre", how: "api", ready: false },
  kyero: { name: "Kyero", short: "Kyero", how: "feed", ready: true },
  thinkspain: { name: "thinkSPAIN", short: "thinkSPAIN", how: "feed", ready: true },
} as const;
export type PortalId = keyof typeof PORTALS;

/** Campos de conexión que pide cada portal con API. «need»: lo mínimo para darla por conectada. */
export const CRED_FIELDS = {
  api_key: { es: "Clave de API", en: "API key", secret: true },
  user: { es: "Usuario", en: "User", secret: false },
  password: { es: "Contraseña", en: "Password", secret: true },
  client_id: { es: "Código de cliente", en: "Client code", secret: false },
  agency_id: { es: "ID de agencia", en: "Agency ID", secret: false },
  agent_id: { es: "ID de agente", en: "Agent ID", secret: false },
} as const;
export type CredField = keyof typeof CRED_FIELDS;
export const PORTAL_CREDS: Partial<Record<PortalId, { fields: CredField[]; need: CredField[][] }>> = {
  fotocasa: { fields: ["api_key", "user", "password", "agency_id", "agent_id"], need: [["api_key"], ["user", "password"]] },
  pisoscom: { fields: ["api_key", "user", "password", "client_id"], need: [["api_key"], ["user", "password"]] },
  yaencontre: { fields: ["api_key", "client_id"], need: [["api_key"]] },
};

/** Limpia y valida las claves de un portal. Devuelve el motivo si no basta con lo que se ha pegado. */
export function parseCredentials(portal: PortalId, input: Record<string, unknown>): { ok: true; credentials: Partial<Record<CredField, string>> } | { ok: false; error: string } {
  const spec = PORTAL_CREDS[portal];
  if (!spec) return { ok: false, error: "Este portal se conecta con la URL del feed, sin claves." };
  const credentials: Partial<Record<CredField, string>> = {};
  for (const f of spec.fields) {
    const v = String(input[f] ?? "").trim();
    if (v.length > 400) return { ok: false, error: "Alguno de los datos es demasiado largo." };
    if (v) credentials[f] = v;
  }
  if (!spec.need.some((group) => group.every((f) => credentials[f]))) return { ok: false, error: "Pega la clave de API, o el usuario y la contraseña, que te ha dado el portal." };
  return { ok: true, credentials };
}

/** «abcd…wxyz»: lo justo para reconocer una clave guardada sin mostrarla. */
export const maskSecret = (v: string) => (v.length <= 8 ? "••••" : `${v.slice(0, 4)}…${v.slice(-4)}`);

/* ------------------------------ Portales de cada inmueble ------------------------------ */

export const PORTAL_IDS = Object.keys(PORTALS) as PortalId[];

/**
 * ¿Está conectado el portal? Los de API, con claves guardadas o marcados como activos; los de feed,
 * cuando la agencia tiene feed y el portal no está pausado.
 */
export function isConnected(c: { portal: PortalId; status: string; hasCredentials: boolean }, hasFeed: boolean): boolean {
  if (c.status === "pausado") return false;
  return PORTALS[c.portal].how === "feed" ? hasFeed : c.hasCredentials || c.status === "activo";
}

/** Portales en los que sale un inmueble: los elegidos (o todos los conectados si no se ha elegido). */
export function assetPortals(chosen: string[] | null | undefined, connected: PortalId[]): PortalId[] {
  if (!chosen) return connected;
  return connected.filter((p) => chosen.includes(p));
}

/** Guarda «todos» como null para que un portal conectado más tarde también lo reciba. */
export const normalizeChoice = (chosen: PortalId[], connected: PortalId[]): PortalId[] | null =>
  connected.length > 0 && connected.every((p) => chosen.includes(p)) ? null : PORTAL_IDS.filter((p) => chosen.includes(p));

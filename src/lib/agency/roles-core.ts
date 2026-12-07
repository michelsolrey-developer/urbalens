/**
 * Roles de una agencia y lo que puede hacer cada uno. Sin dependencias de servidor: se usa en el panel y en los tests.
 *
 *   viewer · Lectura     ve todo, no cambia nada.
 *   editor · Prepara     crea y edita: inmuebles, contactos, documentos, borradores.
 *   agent  · Aprueba     además aprueba lo que sale fuera: publica, envía, comparte, decide lo que propone la IA.
 *   admin  · Administra  además gestiona el equipo, la marca, las claves, las conexiones y los borrados.
 *   owner  · Titular     como administra; es quien creó la agencia.
 */
export type Role = "owner" | "admin" | "agent" | "editor" | "viewer";
export type Perm = "leer" | "escribir" | "aprobar" | "administrar";

export const ROLES: Role[] = ["viewer", "editor", "agent", "admin", "owner"];
/** Roles que se pueden dar al invitar o cambiar a alguien (el titular no se reparte). */
export const ASSIGNABLE: Exclude<Role, "owner">[] = ["viewer", "editor", "agent", "admin"];

const LEVEL: Record<Role, number> = { viewer: 0, editor: 1, agent: 2, admin: 3, owner: 3 };
const NEED: Record<Perm, number> = { leer: 0, escribir: 1, aprobar: 2, administrar: 3 };

export const isRole = (v: unknown): v is Role => typeof v === "string" && (ROLES as string[]).includes(v);
export const can = (role: Role, perm: Perm) => (LEVEL[role] ?? -1) >= NEED[perm];

export const ROLE_LABEL: Record<Role, [es: string, en: string]> = {
  viewer: ["Lectura", "Read only"],
  editor: ["Prepara", "Prepares"],
  agent: ["Aprueba", "Approves"],
  admin: ["Administra", "Admin"],
  owner: ["Titular", "Owner"],
};

export const ROLE_DESC: Record<Role, [es: string, en: string]> = {
  viewer: ["Ve inmuebles, contactos e informes. No cambia nada.", "Sees properties, contacts and reports. Changes nothing."],
  editor: ["Crea y edita fichas, contactos y borradores. No publica ni envía.", "Creates and edits records, contacts and drafts. Doesn't publish or send."],
  agent: ["Además aprueba: publica anuncios, envía a clientes y decide lo que propone la IA.", "Also approves: publishes listings, sends to clients and decides on AI proposals."],
  admin: ["Además gestiona el equipo, la marca, las claves y las conexiones.", "Also manages the team, brand, keys and connections."],
  owner: ["Creó la agencia. Puede hacer todo.", "Created the agency. Can do everything."],
};

export const PERM_LABEL: Record<Perm, [es: string, en: string]> = {
  leer: ["ver", "view"],
  escribir: ["crear o editar", "create or edit"],
  aprobar: ["aprobar o enviar", "approve or send"],
  administrar: ["administrar", "administer"],
};

/** El rol mínimo que tiene un permiso (para decir a quién pedirlo). */
export const minRole = (perm: Perm): Role => ROLES.find((r) => can(r, perm)) ?? "admin";

import type { Reglas } from "../src/lib/composicion";

/**
 * Reglas de composición por pantalla. Cada corrección de diseño que se repite se añade aquí como regla,
 * para que `npm run composicion` la compruebe sola la próxima vez.
 * `tactil` (selector) limita la comprobación de 44 px a esa zona de la pantalla.
 */
export type Pagina = { nombre: string; ruta: string; reglas: Reglas; tactil?: string };

export const PAGINAS: Pagina[] = [
  {
    nombre: "Acceso",
    ruta: "/login?tipo=agencia",
    tactil: ".auth-card",
    reglas: {
      centradoH: [".auth-mark", ".auth-card"],
      centradoV: ".auth-main",
      cerca: [[".auth-mark", ".auth-card", 24]],
      cabe: [".auth-card"],
      jerarquia: [[".auth-primary", ".pw-label .auth-link"], [".auth-title", ".auth-sub"]],
    },
  },
  {
    nombre: "Contraseña nueva",
    ruta: "/clave?next=/panel",
    tactil: ".auth-card",
    reglas: {
      centradoH: [".auth-mark", ".auth-card"],
      centradoV: ".auth-main",
      cerca: [[".auth-mark", ".auth-card", 24]],
      cabe: [".auth-card"],
      jerarquia: [[".auth-title", ".auth-sub"]],
    },
  },
  {
    nombre: "Impago en la ficha del alquiler",
    ruta: "/panel/alquileres/abcd0000-0000-4000-8000-000000000001",
    tactil: ".imp",
    reglas: {
      cerca: [[".imp-sub", ".imp-promise", 24]],
      jerarquia: [[".imp-h b", ".imp-sub"], [".imp-steps li:first-child span", ".imp-steps small"]],
    },
  },
  {
    nombre: "Edificios",
    ruta: "/panel/inmuebles?ver=edificios",
    tactil: ".ed-top",
    reglas: { cabe: [".ed-top"], jerarquia: [[".tbl-buildings .addr", ".tbl-buildings .muted"]] },
  },
  {
    nombre: "Ficha de edificio",
    ruta: "/panel/edificios/b1d00000-0000-4000-8000-000000000001",
    tactil: ".tbl-units",
    reglas: { cabe: [".ed-facts", ".cap-stats"], jerarquia: [[".cap-stats b", ".cap-stats span"], [".ed-facts b", ".ed-facts span"]] },
  },
  {
    nombre: "Clientes",
    ruta: "/panel/clientes",
    tactil: ".tbl-clients",
    reglas: { cabe: [".ed-top"], jerarquia: [[".tbl-clients .addr", ".tbl-clients .cl-name .muted"]] },
  },
  {
    nombre: "Ficha de cliente",
    ruta: "/panel/clientes/c1e00000-0000-4000-8000-000000000001",
    tactil: ".tbl-client-units",
    reglas: { cabe: [".ed-facts", ".cap-stats"], jerarquia: [[".cap-stats b", ".cap-stats span"], [".ed-facts b", ".ed-facts span"]] },
  },
  {
    nombre: "Portal del cliente propietario",
    ruta: "/propietario/clienteportaltoken1234567",
    tactil: ".vb-card",
    reglas: { centradoH: [".vb-card"], jerarquia: [[".vb-card h1", ".vb-sub"]] },
  },
  {
    nombre: "Alquileres gestionados",
    ruta: "/panel/alquileres",
    tactil: ".imp-sum",
    reglas: { cabe: [".imp-sum"], jerarquia: [[".cap-stats b", ".cap-stats small"], [".imp-sum-l b", ".imp-sum-l span"], [".imp-sum-h h2", ".imp-sum-f"]] },
  },
  {
    nombre: "Plan de pagos del inquilino",
    ruta: "/plan/plandepruebatoken1234567",
    tactil: ".vb-card",
    reglas: {
      centradoH: [".vb-card"],
      cabe: [".vb-go"],
      jerarquia: [[".vb-card h1", ".vb-sub"]],
    },
  },
];

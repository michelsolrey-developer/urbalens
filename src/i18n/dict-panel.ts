/** Etiquetas fijas del panel que se calculan en la lógica (analítica, etapas, meses) y su versión en inglés. */
export const PANEL_EXACT: Record<string, string> = {
  // Meses abreviados (solo los que cambian)
  Ene: "Jan", Abr: "Apr", Ago: "Aug", Dic: "Dec",
  // Etapas
  Nuevo: "New", Contactado: "Contacted", Visita: "Viewing", Oferta: "Offer", Ganado: "Won", Perdido: "Lost",
  // Antigüedad
  "≤ 1 semana": "≤ 1 week", "≤ 1 sem.": "≤ 1 wk", "1–4 semanas": "1–4 weeks", "1–4 sem.": "1–4 wk", "1–3 meses": "1–3 months", "1–3 m": "1–3 mo", "3+ meses": "3+ months", "3+ m": "3+ mo",
  // Clientes
  Compradores: "Buyers", Propietarios: "Owners", Inquilinos: "Tenants", Otros: "Others",
  // Motivos de pérdida
  "Sin motivo anotado": "No reason recorded", "Otros motivos": "Other reasons",
  // Trabajo de la IA
  "Informes de inmueble": "Property reports", "Documentos leídos": "Documents read", "Fotos descritas": "Photos described", "Anuncios redactados": "Listings written",
  "Contratos redactados": "Contracts drafted", "Peticiones de documentación": "Document requests", "Trámites preparados": "Procedures prepared",
  // Otros
  Inmueble: "Property", Venta: "Sale", Alquiler: "Rental",
};

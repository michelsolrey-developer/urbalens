import { REPORT } from "./report";
import { B2, buildingAssets, buildingFx, buildingRentFx, clientFx, CL1, CL3 } from "./buildings";
/* Datos de prueba ficticios del panel (correos en dominios example). demo = datos amables; worst = peor caso realista. */
const now = Date.now();
const ago = (d: number) => new Date(now - d * 86400000).toISOString();
const ahead = (d: number) => new Date(now + d * 86400000).toISOString();
const AG = "ag1";
const U = (p: string, i: number | string) => `${p}-0000-4000-8000-${String(i).padStart(12, "0")}`;

const agency = { id: AG, name: "Finques Gràcia", slug: "finques-gracia", brand_color: "#0F5B57", logo_url: null, contact_email: "hola@example.com", contact_phone: "932 000 000", website: "https://example.com", plan: "pro", trial_ends_at: null, legal_name: "Finques Gràcia SL", tax_id: "B00000000" };
const agencyWorst = { ...agency, name: "Administració de Finques i Serveis Immobiliaris Sant Gervasi-Galvany", plan: "prueba", trial_ends_at: ahead(1), website: "https://example.com" };

type A = Record<string, unknown>;
const asset = (i: number, o: A): A => ({
  id: U("aaaaaaaa", i), agency_id: AG, external_ref: `P-20${40 + i}`, title: null, address: "Carrer de Verdi 34", ref_catastral: "0738606DF2803G0001XA", floor: "3", door: "1",
  operation: "venta", price: 385000, m2: 75, report_status: "listo", alert_level: "green", alerts: [], created_at: ago(20 + i), updated_at: ago(i),
  property_type: "piso", bedrooms: 2, bathrooms: 1, market_status: "disponible", publish_portals: false, portals: [], listing: null, agent_id: "u1", property_id: null, report_id: null, building_id: null, parent_id: null, client_id: null, ...o,
});

const alertsRed = [{ level: "red", code: "doc-cee", text: "Falta el certificado energético: es obligatorio para anunciar.", doc: "cee" }, { level: "amber", code: "doc-nota_simple", text: "Pide la nota simple antes de comprometer la venta.", doc: "nota_simple" }];
const alertsAmber = [{ level: "amber", code: "ite", text: "La ITE vence en 3 meses.", doc: "ite" }];

const demoAssets = [
  asset(1, { alert_level: "red", alerts: alertsRed, price: 420000, client_id: CL3 }),
  asset(2, { address: "Carrer del Torrent de l'Olla 112", ref_catastral: "0941207DF2804A0012QW", operation: "alquiler", price: 1350, alert_level: "amber", alerts: alertsAmber, publish_portals: true, portals: ["fotocasa"], building_id: B2, client_id: CL1 }),
  asset(3, { address: "Passeig de Sant Joan 58", ref_catastral: "1236805DF3813E0007LM", price: 610000, m2: 102, bedrooms: 3, client_id: CL1 }),
  asset(4, { address: "Carrer de Sants 210", ref_catastral: "", report_status: "generando", alert_level: "unknown", stage: "captacion" }),
];

const longAddr = "Carrer de Sant Antoni Maria Claret 318-320, Escalera B, Ático 2.ª, 08041 Barcelona";
const worstAssets = [
  asset(1, { address: longAddr, title: "Ático dúplex con terraza de 60 m² y vistas a la Sagrada Família, totalmente reformado, con plaza de aparcamiento y trastero incluidos", external_ref: "FINQ-SANTGERVASI-2026-000184-B", ref_catastral: "9872023VH5797S0001WX", floor: "Ático", door: "2.ª", price: 12500000, m2: 1240, bedrooms: 12, bathrooms: 9, alert_level: "red", alerts: [...alertsRed, { level: "red", code: "cedula", text: "La cédula de habitabilidad está caducada desde el 14 de marzo de 2019 y hay que renovarla antes de firmar las arras con el comprador.", doc: "cedula" }, { level: "amber", code: "x1", text: "Revisa el acta de la última junta." }, { level: "amber", code: "x2", text: "Derrama aprobada pendiente." }], publish_portals: true, portals: ["fotocasa", "pisoscom", "yaencontre", "kyero", "thinkspain"] }),
  asset(2, { address: "C/ Sants 1", ref_catastral: null, floor: null, door: null, price: null, m2: null, bedrooms: null, bathrooms: null, operation: "alquiler_temporada", report_status: "error", alert_level: "unknown", external_ref: null }),
  asset(3, { address: "Avinguda Diagonal 640", price: 0, operation: "alquiler", alert_level: "amber", alerts: alertsAmber, market_status: "reservado" }),
  ...Array.from({ length: 60 }, (_, k) => asset(10 + k, { address: `Carrer de Mallorca ${100 + k}`, external_ref: `P-${1000 + k}`, alert_level: k % 3 === 0 ? "red" : k % 3 === 1 ? "amber" : "green", alerts: k % 3 === 0 ? alertsRed : k % 3 === 1 ? alertsAmber : [] })),
];

const contact = (i: number, o: A): A => ({ id: U("cccccccc", i), agency_id: AG, full_name: "Laura Gómez", email: "laura.gomez@example.com", phone: "612 345 678", address: null, roles: ["comprador"], notes: null, source: "Idealista", legal_basis: "precontractual", marketing_consent: false, id_doc: null, created_at: ago(10 + i), updated_at: ago(i), ...o });
const demoContacts = [contact(1, {}), contact(2, { full_name: "Marc Ribas", email: "marc.ribas@example.com", roles: ["propietario"] }), contact(3, { full_name: "Elena Torres", roles: ["inquilino"], phone: null })];
const worstContacts = [
  contact(1, { full_name: "Aleksandra Wiśniewska-Kowalczyk de los Santos Montgomery III", email: "bartholomew.fitzgerald@example.com", phone: "+44 7700 900123 ext. 4567", roles: ["comprador", "propietario", "inquilino"], notes: "Prefiere WhatsApp. Busca ático con terraza en Sant Gervasi, Sarrià o Pedralbes; presupuesto flexible si hay parking para dos coches." }),
  contact(2, { full_name: "Jo", email: null, phone: null, roles: [], source: null }),
  contact(3, { full_name: "王小明 (Wang Xiaoming)", email: "wang.xiaoming@example.com", roles: ["comprador"] }),
  contact(4, { full_name: "🏠 Nguyễn Thị Hương", email: "huong.nguyen@example.vn", roles: ["inquilino"] }),
  ...Array.from({ length: 40 }, (_, k) => contact(10 + k, { full_name: `Contacto ${k + 1} Pérez`, email: `contacto${k}@example.com` })),
];

const lead = (i: number, o: A): A => ({ id: U("bbbbbbbb", i), agency_id: AG, contact_id: U("cccccccc", 1), asset_id: U("aaaaaaaa", 1), kind: "comprador", status: "nuevo", budget: 400000, zone: "Gràcia", needs: "2 habitaciones, ascensor", source: "Idealista", lost_reason: null, assigned_to: "u1", created_at: ago(5 + i), updated_at: ago(i), stage_changed_at: ago(i), agency_contacts: { id: U("cccccccc", 1), full_name: "Laura Gómez", phone: "612 345 678", email: "laura.gomez@example.com", notes: null }, agency_assets: { id: U("aaaaaaaa", 1), address: "Carrer de Verdi 34", title: null, operation: "venta" }, ...o });
const demoLeads = [lead(1, {}), lead(2, { status: "visita", agency_contacts: { id: U("cccccccc", 2), full_name: "Marc Ribas" } }), lead(3, { status: "oferta", kind: "inquilino", budget: 1400 })];
const worstLeads = [
  lead(1, { budget: 12500000, zone: "Sant Gervasi - Galvany, Sarrià - Sant Gervasi, Pedralbes, Les Tres Torres", needs: "Ático con terraza de más de 40 m², plaza de parking doble, trastero, orientación sur, edificio con conserje y piscina comunitaria", agency_contacts: { id: U("cccccccc", 1), full_name: "Aleksandra Wiśniewska-Kowalczyk de los Santos Montgomery III", email: "bartholomew.fitzgerald@example.com", phone: "+44 7700 900123" }, agency_assets: { id: U("aaaaaaaa", 1), address: longAddr, title: null } }),
  lead(2, { budget: null, zone: null, needs: null, source: null, agency_contacts: { id: U("cccccccc", 2), full_name: "Jo" }, agency_assets: null, asset_id: null }),
  lead(3, { status: "perdido", lost_reason: "No le encaja el precio después de la segunda visita y ha encontrado otro piso en el mismo barrio a través de otra agencia", agency_contacts: { id: U("cccccccc", 3), full_name: "王小明 (Wang Xiaoming)" } }),
  ...Array.from({ length: 30 }, (_, k) => lead(10 + k, { status: ["nuevo", "contactado", "visita", "oferta", "ganado"][k % 5] })),
];

const act = (i: number, o: A): A => ({ id: U("dddddddd", i), agency_id: AG, kind: "nota", body: "Llamada con la propietaria: acepta bajar el precio a 410.000 €.", actor: "persona", created_by: "u1", due_at: null, done_at: null, section: null, created_at: ago(i), contact_id: U("cccccccc", 1), asset_id: U("aaaaaaaa", 1), lead_id: null, agency_contacts: { full_name: "Laura Gómez" }, agency_assets: { address: "Carrer de Verdi 34", title: null }, ...o });
const demoActs = [act(1, {}), act(2, { kind: "tarea", body: "Pedir la cédula a la propiedad", due_at: ahead(1) }), act(3, { kind: "visita", body: "Visita con Marc Ribas", due_at: ahead(2) })];
const worstActs = [
  act(1, { body: "Llamada larguísima con la propietaria, que explica con detalle toda la historia de la herencia, la división entre los cinco hermanos, el usufructo de la madre y por qué no pueden firmar hasta que el notario de Granollers tenga la escritura de aceptación inscrita en el Registro número 15 de Barcelona. https://www.registradores.org/actualidad/portal-estadistico-registral/estadisticas-de-propiedad", agency_contacts: { full_name: "Aleksandra Wiśniewska-Kowalczyk de los Santos Montgomery III" }, agency_assets: { address: longAddr, title: null } }),
  act(2, { kind: "tarea", body: "Llamar", due_at: ago(12), agency_contacts: null, agency_assets: null, contact_id: null, asset_id: null }),
  act(3, { kind: "sistema", actor: "ia", body: "Informe listo: 3 alertas rojas, 2 ámbar.", agency_contacts: null }),
  ...Array.from({ length: 25 }, (_, k) => act(10 + k, { kind: "tarea", body: `Tarea ${k + 1}: revisar documentación`, due_at: ahead(k % 4) })),
];

const notif = (i: number, o: A): A => ({ id: U("eeeeeeee", i), user_id: "u1", agency_id: AG, kind: "caducidad", level: "amber", title: "La ITE de Carrer de Verdi 34 vence en 30 días", body: "Pide la nueva inspección a la comunidad.", href: "/panel/inmuebles/as1", created_at: ago(i), read_at: null, ...o });
const demoNotifs = [notif(1, {}), notif(2, { kind: "bloqueante", level: "red", title: "Falta el certificado energético en Carrer de Sants 210" })];
const worstNotifs = [notif(1, { title: `Falta el certificado energético en ${longAddr} y no se puede publicar en los portales hasta que lo subas`, body: "El certificado energético es obligatorio para anunciar y vender el inmueble (RD 390/2021). Sin él, Fotocasa, pisos.com, yaencontre, Kyero y thinkspain rechazarán el anuncio." }), ...Array.from({ length: 120 }, (_, k) => notif(10 + k, { read_at: k > 5 ? ago(1) : null }))];

const RUNS = [
  { id: 'r0', agency_id: AG, agent_kind: 'interesados', agent_version: 3, lead_id: null, contact_id: null, asset_id: null, action: 'proponer_visita', decision: '3,4 × la renta: cumple tus criterios (mínimo 3 ×).', draft: 'Hola Marc,\n\nGracias por la documentación: está completa. Puedes elegir la hora de la visita aquí: https://urbalens-pied.vercel.app/visita/…\n\nUn saludo,\nFinques Gràcia', status: 'programada', scheduled_send_at: ahead(0.003), created_at: ago(0.001), decided_at: null, agency_contacts: { full_name: 'Marc Ribas' }, agency_assets: { address: 'Carrer de Sant Magí 24', title: null } },
  { id: 'r1', agency_id: AG, agent_kind: 'interesados', agent_version: 2, lead_id: null, contact_id: null, asset_id: null, action: 'pedir_documentos', decision: 'Pedir DNI/NIE, 3 nóminas, contrato.', draft: 'Hola Laura,\n\nGracias por tu interés en el piso de Sant Magí 24. Para valorar la solicitud necesitamos de cada persona que vaya a firmar: DNI o NIE, las 3 últimas nóminas y el contrato de trabajo.\n\nEn cuanto los tengamos te proponemos una visita.\n\nUn saludo,\nFinques Gràcia', status: 'propuesta', created_at: ago(0.1), decided_at: null, agency_contacts: { full_name: 'Laura Gómez' }, agency_assets: { address: 'Carrer de Sant Magí 24', title: null } },
  { id: 'r2', agency_id: AG, agent_kind: 'interesados', agent_version: 2, lead_id: null, contact_id: null, asset_id: null, action: 'revisar', decision: 'No sabemos por qué inmueble pregunta: revísalo antes de responder.', draft: null, status: 'propuesta', created_at: ago(0.2), decided_at: null, agency_contacts: { full_name: 'Tomeu Riera' }, agency_assets: null },
  { id: 'r3', agency_id: AG, agent_kind: 'documentacion', agent_version: 1, lead_id: null, contact_id: 'c9', asset_id: null, action: 'recordar_propietario', decision: 'Falta: Certificado energético, Recibo del IBI. Recordatorio 2 de 3; el último, hace 3 días.', recipient: 'joan.puig@example.com', subject: 'Recordatorio: documentación de Carrer de Verdi 34', draft: 'Hola, Joan:\n\nTe recuerdo que para el expediente de Carrer de Verdi 34 nos falta:\n- Certificado energético\n- Recibo del IBI\n\nPuedes subirlos aquí, sin registrarte: https://urbalens-pied.vercel.app/subir/…\n\nGracias,\nFinques Gràcia', status: 'propuesta', created_at: ago(0.05), decided_at: null, agency_contacts: { full_name: 'Joan Puig' }, agency_assets: { address: 'Carrer de Verdi 34', title: null } },
  { id: 'r4', agency_id: AG, agent_kind: 'seguimiento', agent_version: 1, lead_id: 'l1', contact_id: 'c1', asset_id: null, action: 'tras_visita', decision: 'Visitó Carrer de Sant Magí 24, Palma el viernes, 4 de diciembre.', recipient: 'laura@example.com', subject: 'Tu visita a Carrer de Sant Magí 24', draft: 'Hola, Laura:\n\n¿Qué te pareció el piso de Sant Magí? Si te encaja, el siguiente paso es enviarnos la documentación y te preparamos la reserva.\n\nUn saludo,\nFinques Gràcia', status: 'propuesta', created_at: ago(0.03), decided_at: null, agency_contacts: { full_name: 'Laura Gómez' }, agency_assets: { address: 'Carrer de Sant Magí 24, Palma', title: null } },
];
const AUDIT = [
  { id: 6, at: ago(0.02), actor: 'persona', user_id: 'u2', role: 'viewer', action: 'denegado:anuncio.publicar', label: null, entity: null, entity_id: null, via: 'panel' },
  { id: 5, at: ago(0.1), actor: 'ia', user_id: null, role: null, action: 'ia.envio', label: 'Agente de documentación', entity: 'envio', entity_id: 'run-0001-aaaa', via: 'agente' },
  { id: 4, at: ago(0.3), actor: 'persona', user_id: 'u1', role: 'owner', action: 'agente.decidir', label: null, entity: null, entity_id: null, via: 'panel' },
  { id: 3, at: ago(0.5), actor: 'ia', user_id: 'u1', role: 'owner', action: 'ia.accion', label: 'Crear un contacto', entity: 'chat', entity_id: 'chat-0001-bbbb', via: 'agente' },
  { id: 2, at: ago(1), actor: 'persona', user_id: 'u1', role: 'owner', action: 'equipo.rol', label: 'Prepara → Lectura', entity: 'miembro', entity_id: 'u2', via: 'panel' },
  { id: 1, at: ago(2), actor: 'sistema', user_id: null, role: null, action: 'sistema.envio', label: 'Visita confirmada', entity: null, entity_id: null, via: 'sistema' },
];
/* Selección: ofertas sobre el inmueble 1 y un enlace para la propietaria. */
const A1 = U("aaaaaaaa", 1);
const offer = (i: number, o: A): A => ({ id: U("eeeeeeee", i), agency_id: AG, asset_id: A1, parent_id: null, party: "interesado", financing: "sin_definir", move_in: null, deposit_months: null, conditions: null, valid_until: null, status: "abierta", created_by: "u1", created_at: ago(i), decided_at: null, decided_via: null, ...o });
const selectionFx = {
  agency_offers: [
    offer(1, { lead_id: U("bbbbbbbb", 3), amount: 405000, financing: "hipoteca_aprobada", valid_until: ahead(5).slice(0, 10), conditions: "Arras del 10 % a la firma" }),
    offer(3, { lead_id: U("bbbbbbbb", 2), amount: 395000, financing: "contado", status: "superada" }),
    offer(2, { lead_id: U("bbbbbbbb", 2), parent_id: U("eeeeeeee", 3), party: "propietario", amount: 412000, financing: "contado" }),
  ],
  agency_owner_links: [{ id: "ol1", token: "propietariotoken1234567890", agency_id: AG, asset_id: A1, contact_id: U("cccccccc", 2), purpose: "seleccion", lead_ids: [U("bbbbbbbb", 2), U("bbbbbbbb", 3), U("bbbbbbbb", 1)], note: "Los tres han visto el piso. Marc paga al contado.", decision: null, views: 2, viewed_at: ago(0.2), expires_at: ahead(12), revoked_at: null, created_at: ago(1), agencies: agency, agency_assets: { id: A1, agency_id: AG, operation: "venta", price: 420000, title: null, address: "Carrer de Verdi 34, 2.º 1.ª", chosen_lead_id: null }, agency_contacts: { full_name: "Marc Ribas" } }],
};

/* Captación: dos propietarios en el embudo y una propuesta abierta 3 veces. */
const capLeads = [
  lead(4, { kind: "propietario", status: "oferta", asset_id: U("aaaaaaaa", 2), contact_id: U("cccccccc", 2), agency_contacts: { id: U("cccccccc", 2), full_name: "Marc Ribas", phone: "622 111 222", email: "marc.ribas@example.com" }, agency_assets: { id: U("aaaaaaaa", 2), address: "Carrer del Torrent de l'Olla 112", title: null, operation: "alquiler", stage: "cartera", report_status: "listo" } }),
  lead(5, { kind: "propietario", status: "nuevo", asset_id: U("aaaaaaaa", 4), contact_id: U("cccccccc", 3), agency_contacts: { id: U("cccccccc", 3), full_name: "Elena Torres", phone: null, email: "elena@example.com" }, agency_assets: { id: U("aaaaaaaa", 4), address: "Carrer de Sants 210", title: null, operation: "venta", stage: "captacion", report_status: "generando" } }),
];
const capFacts = {
  address: "Carrer del Torrent de l'Olla 112", operation: "alquiler", generatedAt: ago(1),
  building: [{ label: "Referencia catastral", value: "0941207DF2804A0012QW", source: "Catastro" }, { label: "Superficie construida", value: "68 m²", source: "Catastro" }, { label: "Año de construcción", value: "1958", source: "Catastro" }, { label: "Certificado energético", value: "Letra E", source: "ICAEN", note: "Inscrito el 12/03/2019." }],
  market: [{ label: "Alquiler medio en el barrio", value: "1.180 €/mes", source: "Incasòl · fianzas depositadas" }, { label: "Zona de mercado residencial tensionado", value: "Sí", source: "Generalitat · àrees de política d'habitatge", note: "El alquiler de vivienda habitual está limitado al índice de referencia." }],
  reference: null,
  papers: [{ label: "Certificado energético", status: "registro", why: "Consta en el registro del ICAEN: letra E, inscrito el 2019-03-12." }, { label: "Cédula de habitabilidad", status: "falta", why: "En Cataluña es necesaria para alquilar como vivienda." }, { label: "Nota simple", status: "falta", why: "Comprueba que quien alquila es el titular." }],
  issues: [{ level: "amber", title: "ITE pendiente", detail: "El edificio debe pasar la inspección técnica antes de 2027.", source: "Ajuntament de Barcelona" }],
};
const capFx = {
  agency_proposals: [{ id: "pp1", token: "propuestatoken1234567890ab", agency_id: AG, asset_id: U("aaaaaaaa", 2), lead_id: U("bbbbbbbb", 4), contact_id: U("cccccccc", 2), operation: "alquiler", price_suggested: 1250, price_note: "Dentro del índice de referencia y en línea con los 3 últimos alquileres de la calle.", fee: "Una mensualidad + IVA, solo si se alquila.", plan: ["Fijamos la renta con los índices oficiales y la demanda de la zona.", "Pedimos la cédula y la nota simple por ti.", "Fotos y anuncio en los principales portales.", "Verificamos la solvencia de cada candidato con sus documentos.", "Te enviamos los mejores candidatos y eliges tú."], note: "Gracias por recibirnos el martes, Marc.", facts: capFacts, views: 3, viewed_at: ago(0.3), response: null, expires_at: ahead(25), revoked_at: null, created_by: "u1", created_at: ago(2), agencies: agency, agency_contacts: { full_name: "Marc Ribas" } }],
};


// Gestión del alquiler: contrato firmado en el piso 2, con cobros, actualización, incidencias, informe y portal.
const A2 = U("aaaaaaaa", 2);
const ym = (back: number) => { const d = new Date(now); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() - back); return d.toISOString().slice(0, 10); };
const K1 = "abcd0000-0000-4000-8000-000000000001";
const rentK = { id: K1, agency_id: AG, asset_id: A2, kind: "alquiler", status: "firmado", start_date: ym(14), end_date: null, monthly_rent: 1250, data: { inicio: ym(14), duracion_anos: 1, renta_mensual: 1250, dia_pago: 5, fianza_meses: 1, zona_tensionada: true }, created_at: ago(430), agency_assets: { id: A2, title: null, address: "Carrer del Torrent de l'Olla 112" } };
const pay = (back: number, due: number, paid: number) => ({ agency_id: AG, contract_id: K1, asset_id: A2, period: ym(back), amount_due: due, amount_paid: paid, paid_at: paid ? ym(back).slice(0, 8) + "04" : null, note: null });
const inc = (i: number, o: A): A => ({ id: `inc${i}`, agency_id: AG, asset_id: A2, contract_id: K1, title: "La caldera no enciende", description: null, reported_by: "inquilino", urgency: "normal", status: "abierta", supplier: null, cost_estimate: null, cost_final: null, payer: null, owner_decision: null, created_at: ago(i * 3), updated_at: ago(i), resolved_at: null, ...o });
const rentFx = {
  agency_contracts: [rentK],
  agency_rent_payments: [pay(1, 1277.5, 1277.5), pay(2, 1277.5, 800), ...Array.from({ length: 12 }, (_, k) => pay(k + 3, k + 3 > 3 ? 1250 : 1277.5, k + 3 > 3 ? 1250 : 1277.5))],
  // Impago: debe parte de hace dos meses y el mes en curso; van tres recordatorios y una promesa incumplida.
  agency_arrears: [{ id: "ar1", agency_id: AG, contract_id: K1, asset_id: A2, status: "activo", since: ym(2).slice(0, 8) + "05", step: 3, step_at: ago(5).slice(0, 10), pending_step: null, promise_date: null, promise_amount: null, paused_until: null, opened_at: ago(46), closed_at: null, updated_at: ago(5) },
    { id: "ar2", agency_id: AG, contract_id: "abcd0000-0000-4000-8000-0000000000a1", asset_id: A2, status: "cerrado", since: ago(72).slice(0, 10), step: 2, step_at: ago(60).slice(0, 10), pending_step: null, promise_date: null, promise_amount: null, paused_until: null, opened_at: ago(70), closed_at: ago(52), updated_at: ago(52) },
    { id: "ar3", agency_id: AG, contract_id: "abcd0000-0000-4000-8000-0000000000a2", asset_id: A2, status: "cerrado", since: ago(62).slice(0, 10), step: 4, step_at: ago(30).slice(0, 10), pending_step: null, promise_date: null, promise_amount: null, paused_until: null, opened_at: ago(60), closed_at: ago(20), updated_at: ago(20) }],
  agency_arrears_events: [
    { id: "ae1", agency_id: AG, contract_id: K1, kind: "abierto", step: null, channel: "sistema", amount: 477.5, due_date: null, note: null, actor: "sistema", created_at: ago(46) },
    { id: "ae2", agency_id: AG, contract_id: K1, kind: "promesa", step: null, channel: "manual", amount: 477.5, due_date: ago(40).slice(0, 10), note: "Lo dijo por teléfono", actor: "persona", created_at: ago(44) },
    { id: "ae3", agency_id: AG, contract_id: K1, kind: "promesa_incumplida", step: null, channel: "sistema", amount: null, due_date: null, note: null, actor: "sistema", created_at: ago(39) },
    { id: "ae4", agency_id: AG, contract_id: K1, kind: "recordatorio", step: 1, channel: "correo", amount: 1755, due_date: null, note: null, actor: "sistema", created_at: ago(14) },
    { id: "ae5", agency_id: AG, contract_id: K1, kind: "recordatorio", step: 2, channel: "correo", amount: 1755, due_date: null, note: null, actor: "sistema", created_at: ago(10) },
    { id: "ae6", agency_id: AG, contract_id: K1, kind: "recordatorio", step: 3, channel: "correo", amount: 1755, due_date: null, note: null, actor: "sistema", created_at: ago(5) },
    { id: "ae7", agency_id: AG, contract_id: K1, kind: "respuesta", step: null, channel: "correo", amount: null, due_date: null, note: "Perdonad el retraso, me han cambiado el día de la nómina. En cuanto cobre os hago una transferencia con lo que pueda.", actor: "inquilino", created_at: ago(2) },
    // Dos impagos ya cerrados (otros contratos) para las métricas de la lista.
    { id: "ae8", agency_id: AG, contract_id: "abcd0000-0000-4000-8000-0000000000a1", kind: "abierto", step: null, channel: "sistema", amount: 950, due_date: null, note: null, actor: "sistema", created_at: ago(70) },
    { id: "ae9", agency_id: AG, contract_id: "abcd0000-0000-4000-8000-0000000000a1", kind: "cerrado", step: null, channel: null, amount: 950, due_date: null, note: "Deuda a cero.", actor: "sistema", created_at: ago(52) },
    { id: "ae10", agency_id: AG, contract_id: "abcd0000-0000-4000-8000-0000000000a2", kind: "abierto", step: null, channel: "sistema", amount: 1200, due_date: null, note: null, actor: "sistema", created_at: ago(60) },
    { id: "ae11", agency_id: AG, contract_id: "abcd0000-0000-4000-8000-0000000000a2", kind: "cerrado", step: null, channel: null, amount: 2400, due_date: null, note: "Deuda a cero.", actor: "sistema", created_at: ago(20) },
  ].reverse(),
  // Plan de otro contrato (no sale en la ficha de K1): sirve para ver la página pública /plan/plandepruebatoken1234567.
  agency_payment_plans: [{ id: "pl1", agency_id: AG, contract_id: "abcd0000-0000-4000-8000-000000000002", token: "plandepruebatoken1234567", total: 1755, periods: [ym(2), ym(0)], installments: [{ date: ahead(16).slice(0, 8) + "05", amount: 585 }, { date: ahead(47).slice(0, 8) + "05", amount: 585 }, { date: ahead(75).slice(0, 8) + "05", amount: 585 }], status: "propuesto", accepted_at: null, expires_at: ahead(14), created_by: "u1", created_at: ago(0.1), agencies: agency }] as A[],
  agency_rent_updates: [{ agency_id: AG, contract_id: K1, effective_date: ym(2), old_rent: 1250, new_rent: 1277.5, pct: 2.2, index_name: "irav", index_ref: "IRAV publicado por el INE", created_at: ago(70) }],
  agency_incidents: [
    inc(1, { title: "Cambiar el termo eléctrico", description: "El termo de 80 l pierde agua por la base. El fontanero recomienda cambiarlo.", status: "aprobacion", supplier: "Fontaneria Puig", cost_estimate: 640 }),
    inc(2, { title: "Persiana del dormitorio atascada", status: "en_curso", supplier: "Persianes Gràcia", cost_estimate: 90, payer: "propietario" }),
    inc(9, { title: "Fuga en el grifo de la cocina", status: "resuelta", cost_final: 75, payer: "propietario", resolved_at: ago(20) }),
  ],
  agency_owner_reports: [
    { id: "rep1", agency_id: AG, contract_id: K1, asset_id: A2, period: ym(1), data: {}, draft: "Hola, Marc:\n\nTe resumimos el mes en Carrer del Torrent de l'Olla 112.\nLa renta del mes (1.277,5 €) está cobrada.\nIncidencia: Persiana del dormitorio atascada (en reparación, 90 €).\n\nUn saludo,\nFinques Gràcia", status: "borrador", approved_at: null, sent_at: null, sent_via: null },
    { id: "rep0", agency_id: AG, contract_id: K1, asset_id: A2, period: ym(2), data: {}, draft: "Hola, Marc:\n\nTe resumimos el mes en Carrer del Torrent de l'Olla 112.\nEste mes se han cobrado 800 € de 1.277,5 €. Hemos hablado con el inquilino y abonará el resto con la próxima renta.\nNo ha habido incidencias este mes.\n\nUn saludo,\nFinques Gràcia", status: "enviado", approved_at: ago(35), sent_at: ago(35), sent_via: "correo" },
  ],
  agency_owner_links_gestion: { id: "ol2", token: "gestiontoken1234567890abcd", agency_id: AG, asset_id: A2, contact_id: U("cccccccc", 2), purpose: "gestion", lead_ids: [], note: null, decision: null, views: 4, viewed_at: ago(1), expires_at: ahead(300), revoked_at: null, created_at: ago(30), agencies: agency, agency_contacts: { full_name: "Marc Ribas" } },
};
const SUPPLIERS = [
  { id: "5a000000-0000-4000-8000-000000000001", agency_id: AG, name: "Jordi Puig", company: "Fontaneria Puig", trades: ["fontaneria", "humedades"], zones: ["Gràcia", "Eixample"], phone: "+34612345678", email: null, preferred_channel: "whatsapp", callout_fee: 35, notes: "Rápido con urgencias. Prefiere WhatsApp.", rating: 4.8, jobs_done: 23, active: true, updated_at: ago(3) },
  { id: "5a000000-0000-4000-8000-000000000002", agency_id: AG, name: "Núria Vidal", company: "Electricitat Vidal", trades: ["electricidad", "electrodomesticos"], zones: ["Gràcia", "Sant Gervasi"], phone: "+34622334455", email: "nuria@electricitatvidal.example", preferred_channel: "email", callout_fee: 40, notes: null, rating: 4.5, jobs_done: 11, active: true, updated_at: ago(12) },
  { id: "5a000000-0000-4000-8000-000000000003", agency_id: AG, name: "Cerrajería 24h Ramos", company: null, trades: ["cerrajeria"], zones: [], phone: "+34633445566", email: null, preferred_channel: "enlace", callout_fee: 60, notes: "Solo para urgencias fuera de horario.", rating: null, jobs_done: 0, active: true, updated_at: ago(40) },
  { id: "5a000000-0000-4000-8000-000000000004", agency_id: AG, name: "Climatització Serra", company: "Serra i Fills SL", trades: ["climatizacion"], zones: ["Les Corts"], phone: "+34644556677", email: "avisos@serra.example", preferred_channel: "email", callout_fee: null, notes: null, rating: 3.9, jobs_done: 4, active: false, updated_at: ago(90) },
];
const AGENT_CHAT = { id: "c4a7c4a7-0000-4000-8000-000000000001", agency_id: AG, user_id: "u1", kind: "agente", query: "Da de alta a Jordi Puig, fontanero", address: null, verified_at: null, updated_at: ago(0.01), created_at: ago(0.01),
  messages: [
    { role: "user", text: "Da de alta a Jordi Puig, fontanero de Fontaneria Puig. Trabaja en Gràcia y Eixample, móvil 612 34 56 78, prefiere WhatsApp. Cobra 35 € la salida.", at: ago(0.02) },
    { role: "assistant", text: "He buscado y no lo tenías. He preparado el alta de **Jordi Puig** (fontanería, Gràcia y Eixample, avisos por WhatsApp). Revísala y confírmala en la tarjeta.", at: ago(0.01), actions: ["ac-sup-1"] },
    { role: "user", text: "En la fuga de Verdi 34, pídele a Marc que apruebe el presupuesto de Jordi.", at: ago(0.009) },
    { role: "assistant", text: "En **INC-2481** el presupuesto es de 380 €, por encima de tus 300 €: lo decide el propietario. He preparado el paso «Pedir al propietario». Confírmalo en la tarjeta.", at: ago(0.008), actions: ["ac-case-1"] },
  ],
  actions: [{ id: "ac-sup-1", type: "proponer_proveedor", status: "pendiente", created_at: ago(0.01), input: { nombre: "Jordi Puig", empresa: "Fontaneria Puig", oficios: ["fontaneria", "humedades"], zonas: ["Gràcia", "Eixample"], telefono: "612 34 56 78", canal: "whatsapp", precio_salida: 35 } }, { id: "ac-case-1", type: "mover_orden", status: "pendiente", created_at: ago(0.008), input: { caso_id: U("7e7e7e7e", 1), orden_id: U("7c7c7c7c", 1), accion: "propietario" } }],
};
/* Bandeja: un caso por estado. Las tablas embebidas van en la propia fila, como las devuelve Supabase. */
const TH = (i: number) => U("7e7e7e7e", i);
const thread = (i: number, ref: string, subject: string, address: string, o: A = {}): A => ({ id: TH(i), agency_id: AG, ref, subject, status: "abierta", needs_reply: false, last_message_at: ago(i * 0.04), asset_id: U("aaaaaaaa", i), incident_id: null, created_at: ago(3), agency_assets: { address, title: null }, ...o });
const THREADS = [
  thread(1, "INC-2481", "Fuga de agua en el baño", "Carrer de Verdi 34, 2º 1ª", { incident_id: U("7b7b7b7b", 1), last_message_at: ago(0.04) }),
  thread(2, "INC-2479", "La caldera no enciende", "Carrer de Torrijos 12, 4º 2ª", { needs_reply: true, incident_id: U("7b7b7b7b", 2) }),
  thread(3, "INC-2476", "Persiana del salón rota", "Travessera de Gràcia 88, 1º"),
  thread(4, "INC-2474", "Humedad en el dormitorio", "Carrer del Robí 7, bajos", { last_message_at: ago(1.2), ai_paused: true, ai_paused_by: "u1", ai_paused_at: ago(1) }),
  thread(5, "INC-2470", "Cerradura del portal atascada", "Carrer de Sant Magí 24, 3º"),
  thread(6, "INC-2466", "Cambio de bombín", "Carrer de Verdi 34, 2º 1ª", { last_message_at: ago(2.1) }),
  thread(7, "INC-2460", "Revisión del aire acondicionado", "Carrer de Bonavista 3, ático", { status: "cerrada", last_message_at: ago(6) }),
];
const part = (t: number, i: number, display_name: string, role: string): A => ({ id: U("7f7f7f7f", t * 10 + i), agency_id: AG, thread_id: TH(t), display_name, role, channel: role === "proveedor" ? "enlace" : "whatsapp", phone: null, email: null, contact_id: null, supplier_id: null, token_expires_at: ahead(30), revoked_at: null, share_contact: false, wa_window_until: null, last_notified_at: null, last_seen_at: null, created_at: ago(3) });
const PARTS = [
  part(1, 1, "Elena Torres", "inquilino"), part(1, 2, "Marc Ribas", "propietario"), part(1, 3, "Jordi Puig", "proveedor"),
  part(2, 1, "Pau Ferrer", "inquilino"), part(2, 2, "Rosa Camps", "propietario"),
  part(3, 1, "Aina Soler", "inquilino"), part(3, 2, "Núria Vidal", "proveedor"),
  part(4, 1, "Hugo Martín", "inquilino"), part(4, 2, "Carme Bosch", "propietario"),
  part(5, 1, "Lucía Romero", "inquilino"), part(5, 2, "Cerrajería 24h Ramos", "proveedor"),
  part(6, 1, "Elena Torres", "inquilino"), part(6, 2, "Cerrajería 24h Ramos", "proveedor"),
  part(7, 1, "Sergi Pons", "inquilino"), part(7, 2, "Climatització Serra", "proveedor"),
];
const msg = (t: number, i: number, body: string, direction: string, who: number | null, o: A = {}): A => ({ id: U("7d7d7d7d", t * 10 + i), thread_id: TH(t), body, direction, lane_participant_id: who ? U("7f7f7f7f", t * 10 + who) : null, author_participant_id: direction === "entrante" && who ? U("7f7f7f7f", t * 10 + who) : null, author_kind: direction === "entrante" ? "participante" : direction === "sistema" ? "sistema" : "ia", ai_generated: direction === "saliente", author_user_id: null, attachments: [], channel: "whatsapp", error: null, status: direction === "entrante" ? "recibido" : direction === "interno" ? "enviado" : "entregado", sent_at: null, created_at: ago(t * 0.04 + (9 - i) * 0.01), ...o });
const MSGS = [
  msg(1, 1, "Hola, hay agua saliendo por debajo del lavabo del baño y está mojando el suelo del pasillo.", "entrante", 1, { created_at: ago(0.3) }),
  msg(1, 2, "Gracias, Elena. Cierra la llave de paso del baño si puedes. Hoy mismo te digo quién va a ir.", "saliente", 1, { created_at: ago(0.29) }),
  msg(1, 3, "Nueva orden: fuga bajo el lavabo del baño. Pedimos presupuesto antes de empezar.", "sistema", 3, { channel: "enlace", created_at: ago(0.25) }),
  msg(1, 4, "Puedo ir mañana a primera hora. Es el latiguillo y el sellado: 380 € con IVA.", "entrante", 3, { channel: "enlace", created_at: ago(0.12) }),
  msg(1, 5, "Presupuesto de Jordi Puig: 380 €. Supera los 300 €: lo decide el propietario.", "sistema", null, { channel: "panel", created_at: ago(0.11) }),
  msg(1, 6, "Hola Marc, en tu piso de Verdi 34 hay una fuga en el baño. Jordi, el fontanero, ha pasado presupuesto: 380 € con IVA, y puede ir mañana a primera hora. ¿Lo apruebas?", "saliente", 2, { status: "aprobacion", created_at: ago(0.05), rule_action: "responder_libre", ai_reasons: [["Responder con texto propio: lo revisas antes de que salga.", "Free-text reply: you review it before it goes out."], ["Falta un dato para responder", "A detail is missing to reply"]] }),
  msg(1, 7, "Elena trabaja de mañanas: mejor que Jordi pase antes de las 9.", "interno", null, { channel: "panel", author_kind: "persona", ai_generated: false, created_at: ago(0.04) }),
  msg(2, 1, "Sigue sin encender y hoy tenemos un bebé en casa. ¿Puede venir alguien hoy?", "entrante", 1),
  msg(2, 2, "El Gestor IA no responde a Pau: lo decide una persona.\n· Es urgente y hay un bebé en casa.\n· El tono es tenso", "interno", 1, { channel: "panel", author_kind: "ia", ai_generated: true, rule_action: "responder_libre", ai_reasons: [["Es urgente y hay un bebé en casa.", "Urgent, and there is a baby at home."], ["El tono es tenso", "The tone is tense"]] }),
  msg(3, 1, "Hola Aina, Núria Vidal te propondrá dos horas para venir esta semana.", "saliente", 1),
  msg(3, 2, "Hola Núria: ¿te va bien el jueves por la mañana para la persiana de Travessera de Gràcia 88?", "saliente", 2, { status: "aprobacion", channel: "enlace" }),
  msg(3, 3, "Perfecto, gracias. ¿Me avisáis cuando sepáis el día?", "entrante", 1, { created_at: ago(0.004) }),
  msg(3, 4, "Hola, Aina. Sí: en cuanto Núria confirme el día te escribimos por aquí.", "saliente", 1, { status: "programado", created_at: ago(0.001), send_after: ahead(0.003), rule_action: "responder_plantilla" }),
  msg(4, 1, "Hola Carme, ¿podemos pedir a un técnico que valore la humedad del dormitorio?", "saliente", 2),
  msg(5, 1, "El cerrajero ha aceptado el encargo. Le hemos pasado tu teléfono para concretar.", "saliente", 1),
  msg(5, 2, "¿Puede venir el martes a las 17:00? Antes trabajo.", "entrante", 1, { created_at: ago(0.02) }),
  msg(6, 1, "Cita confirmada el jueves 21 a las 10:00.", "saliente", 1),
  msg(6, 2, "Al final paso el lunes a las 10 en lugar del jueves, si os va bien.", "entrante", 2, { channel: "enlace", created_at: ago(0.001) }),
  msg(7, 1, "Trabajo verificado por el inquilino. Gracias.", "saliente", 1),
];
const CASE_INCIDENTS = [
  { id: U("7b7b7b7b", 1), agency_id: AG, asset_id: U("aaaaaaaa", 1), title: "Fuga de agua en el baño", description: "Sale agua por debajo del lavabo y moja el pasillo.", urgency: "alta", status: "en_curso", cost_estimate: 380, owner_decision: null, contract_id: null, created_at: ago(1), updated_at: ago(0.5), agency_assets: { address: "Carrer de Verdi 34, 2º 1ª" } },
  { id: U("7b7b7b7b", 2), agency_id: AG, asset_id: U("aaaaaaaa", 2), title: "La caldera no enciende", description: "Sin agua caliente desde ayer. Hay un bebé en casa.", urgency: "alta", status: "abierta", cost_estimate: null, owner_decision: null, contract_id: null, created_at: ago(1), updated_at: ago(0.5), agency_assets: { address: "Carrer de Torrijos 12, 4º 2ª, Gràcia" } },
];
const wo = (t: number, status: string, o: A = {}): A => ({ id: U("7c7c7c7c", t), agency_id: AG, thread_id: TH(t), status, needs_quote: false, quote_amount: null, slots: [], history: [], scheduled_start: null, description: "Trabajo de la incidencia.", ...(status === "programada" ? { scheduled_start: ahead(2), scheduled_end: ahead(2.08) } : {}), updated_at: ago(t * 0.04), created_at: ago(2), ...o });
const step = (move: string, rule: string, reasons: [string, string][], o: A = {}): A => ({ id: "st-" + move, move, rule, amount: null, slot: null, reasons, lane: null, who: null, message: null, at: ago(0.001), apply_after: null, from_status: "aceptada", ...o });
const ORDERS = [wo(1, "presupuestada", { quote_amount: 380, needs_quote: true, supplier_id: U("5a000000", 1), incident_id: U("7b7b7b7b", 1), description: "Fuga bajo el lavabo del baño.", slots: [], history: [], agency_suppliers: { name: "Jordi Puig", phone: null, email: null } }), wo(5, "aceptada", { ai_pending: step("programar", "proponer_cita", [["Lucía propone el martes 22 de diciembre a las 17:00.", "Lucía proposes Tuesday 22 December at 17:00."], ["La fecha la propone el inquilino y el proveedor aún no la ha confirmado.", "The tenant proposed the date and the supplier hasn't confirmed it."]]) }), wo(6, "programada", { ai_pending: step("programar", "proponer_cita", [["Cerrajería 24h Ramos propone el lunes 21 de diciembre a las 10:00.", "The locksmith proposes Monday 21 December at 10:00."], ["Proponer o fijar una cita: riesgo medio, se hace sola.", "Propose or book a visit: medium risk, done on its own."]], { apply_after: ahead(0.0013), from_status: "programada" }) }), wo(7, "verificada")];
// Resumen de cada caso, igual que lo mantienen los triggers de la base de datos (thread_summary_*).
for (const t of THREADS) {
  const ms = MSGS.filter((m: A) => m.thread_id === t.id);
  const last = ms.filter((m: A) => m.direction !== "sistema").sort((a: A, b: A) => String(b.created_at).localeCompare(String(a.created_at)))[0];
  const os = ORDERS.filter((o: A) => o.thread_id === t.id).sort((a: A, b: A) => String(b.updated_at ?? "").localeCompare(String(a.updated_at ?? "")));
  Object.assign(t, {
    last_body: last ? String(last.body).slice(0, 160) : null, last_direction: last?.direction ?? null, last_author_participant_id: last?.author_participant_id ?? null,
    pending_approval: ms.filter((m: A) => m.status === "aprobacion").length, failed_count: ms.filter((m: A) => m.status === "fallido").length,
    order_status: os[0]?.status ?? null, step_pending: os.filter((o: A) => o.ai_pending && !(o.ai_pending as A).apply_after).length,
  });
}

/* Reglas de la IA (paso 6): una con horario, otra con importe; resultados para ver «Pasar a automático» y «Volver a propuesta». */
const AI_RULES = [
  { agency_id: AG, scope: "gestor", action: "responder_plantilla", risk: null, mode: null, limits: { from: "08:00", to: "22:00" }, updated_at: ago(3) },
  { agency_id: AG, scope: "gestor", action: "encargar", risk: null, mode: "propuesta", limits: { max_eur: 250 }, updated_at: ago(3) },
];
const outs = (scope: string, action: string, n: number, bad: number[]) => Array.from({ length: n }, (_, i) => ({ agency_id: AG, scope, action, outcome: bad.includes(i) ? "corregida" : "tal_cual", created_at: ago(i * 0.3) }));
const AI_OUTCOMES = [...outs("gestor", "responder_libre", 50, [37]), ...outs("asistente", "proponer_nota", 12, [4]), ...outs("documentacion", "recordar_propietario", 20, [1, 6, 11])];
const base = { agency_ai_rules: AI_RULES, agency_ai_outcomes: AI_OUTCOMES, agency_connections: [{ id: 'cn1', agency_id: AG, provider: 'google', account_email: 'alquiler@example.com', status: 'activa', last_error: null, last_synced_at: ago(0.01), created_at: ago(3), scopes: ['https://www.googleapis.com/auth/gmail.readonly', 'https://www.googleapis.com/auth/gmail.send'] }], agency_visit_links: [{ token: 'tokendeprueba1234567890ab', agency_id: AG, lead_id: 'l1', asset_id: 'as-v', expires_at: ahead(10), agencies: agency, agency_assets: { title: null, address: 'Carrer de Sant Magí 24, Palma' }, agency_leads: { contact_id: 'c1', agency_contacts: { full_name: 'Laura Gómez' } } }], agency_visit_bookings: [{ starts_at: ahead(2), asset_id: 'as-v', agency_id: AG, status: 'reservada', lead_id: 'otro' }, { id: 'bk1', starts_at: ahead(3), asset_id: 'as-v', agency_id: AG, status: 'reservada', lead_id: 'l1', activity_id: null }], agency_agent_runs: RUNS, agency_suppliers: SUPPLIERS, agency_threads: THREADS, agency_thread_participants: PARTS, agency_messages: MSGS, agency_work_orders: ORDERS, agency_agents: [{ id: 'g2', agency_id: AG, kind: 'documentacion', enabled: true, instructions: 'Recuérdaselo cada 3 días, como mucho 3 veces.\nTono cordial y breve.\nFirma: Marta, de Finques Gràcia.', rules: { reminderDays: 3, maxReminders: 3, tone: 'Cordial y breve', signature: 'Marta, de Finques Gràcia' }, autonomy: { recordar_propietario: 'automatico' }, autonomous: false, undo_minutes: 5, send_from: '09:00', send_to: '21:00', version: 1, updated_at: ago(1), updated_by: 'u1' }, { id: 'g1', agency_id: AG, kind: 'interesados', enabled: true, instructions: 'Responde en el idioma del interesado.\nPide DNI o NIE, 3 nóminas y contrato.\nCumple si los ingresos suman 3 veces la renta.\nNo aceptamos mascotas en Sant Magí 24.\nNo hay visitas los fines de semana.', rules: { language: 'del_interesado', documents: ['DNI/NIE', '3 nóminas', 'contrato'], incomeMultiple: 3, visitDays: ['lunes','martes','miercoles','jueves','viernes'], exceptions: [{ property: 'Sant Magí 24', rule: 'Sin mascotas' }] }, autonomy: { pedir_documentos: 'automatico' }, autonomous: true, undo_minutes: 5, send_from: '09:00', send_to: '21:00', version: 2, updated_at: ago(1), updated_by: 'u1' }], agencies: [agency], agency_members: [{ user_id: "u1", role: "owner", created_at: ago(90), agency_id: AG, agencies: agency }, { user_id: "u2", role: "viewer", created_at: ago(5), agency_id: AG, agencies: agency }], agency_audit_log: AUDIT, profiles: [{ id: "u1", account_type: "agencia" }], platform_roles: [], agency_files: [], agency_documents: [], agency_shares: [], agency_portals: [], agency_lead_stages: [], agency_chats: [AGENT_CHAT], agency_contracts: [], agency_powers: [], agency_procedures: [], agency_upload_links: [], agency_api_keys: [], agency_invites: [], notification_prefs: [], reports: [REPORT], report_chats: [], agency_buildings: [], agency_clients: [], agency_client_reports: [] };

const SETS: Record<string, Record<string, unknown[]>> = {
  demo: { ...base, ...selectionFx, ...capFx, ...buildingFx, agency_contracts: [...rentFx.agency_contracts, ...buildingRentFx.agency_contracts], agency_rent_payments: [...rentFx.agency_rent_payments, ...buildingRentFx.agency_rent_payments], agency_rent_updates: rentFx.agency_rent_updates, agency_incidents: [...rentFx.agency_incidents, ...CASE_INCIDENTS, ...buildingRentFx.agency_incidents], agency_owner_reports: rentFx.agency_owner_reports, agency_arrears: rentFx.agency_arrears, agency_arrears_events: rentFx.agency_arrears_events, agency_payment_plans: rentFx.agency_payment_plans, agency_clients: clientFx.agency_clients, agency_client_reports: clientFx.agency_client_reports, agency_owner_links: [...selectionFx.agency_owner_links, rentFx.agency_owner_links_gestion, { ...clientFx.agency_owner_links_cliente, agencies: agency }], agency_assets: [...demoAssets, ...buildingAssets], agency_contacts: demoContacts, agency_leads: [...demoLeads, ...capLeads], agency_activities: demoActs, agency_notifications: demoNotifs, agency_asset_contacts: [...buildingRentFx.agency_asset_contacts, { asset_id: U("aaaaaaaa", 1), contact_id: U("cccccccc", 2), role: "propietario", agency_contacts: demoContacts[1], agency_assets: demoAssets[0] }, { asset_id: A2, contact_id: U("cccccccc", 2), role: "propietario", agency_contacts: demoContacts[1], agency_assets: demoAssets[1] }, { asset_id: A2, contact_id: U("cccccccc", 3), role: "inquilino", agency_contacts: demoContacts[2], agency_assets: demoAssets[1] }] },
  worst: { ...base, agencies: [agencyWorst], agency_members: [{ user_id: "u1", role: "owner", created_at: ago(90), agency_id: AG, agencies: agencyWorst }], agency_assets: worstAssets, agency_contacts: worstContacts, agency_leads: worstLeads, agency_activities: worstActs, agency_notifications: worstNotifs, agency_asset_contacts: [{ asset_id: U("aaaaaaaa", 1), contact_id: U("cccccccc", 1), role: "propietario", agency_contacts: worstContacts[0], agency_assets: worstAssets[0] }] },
  empty: { ...base, agency_assets: [], agency_contacts: [], agency_leads: [], agency_activities: [], agency_notifications: [], agency_asset_contacts: [] },
  one: { ...base, agency_assets: [demoAssets[0]], agency_contacts: [demoContacts[0]], agency_leads: [demoLeads[0]], agency_activities: [demoActs[1]], agency_notifications: [demoNotifs[0]], agency_asset_contacts: [] },
};

export const dataset = (name: string) => SETS[name] ?? SETS.demo;

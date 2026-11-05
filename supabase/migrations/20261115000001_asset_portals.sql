-- Portales elegidos para cada inmueble. null = todos los portales conectados de la agencia
-- (así un portal que se conecte más tarde también lo recibe).
alter table public.agency_assets
  add column if not exists portals text[] check (portals <@ array['fotocasa','pisoscom','yaencontre','kyero','thinkspain']::text[]);

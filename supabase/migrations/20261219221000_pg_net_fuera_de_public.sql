-- pg_net quedó en el esquema public (aviso de Supabase «Extension in Public»). No se puede mover con
-- ALTER EXTENSION, así que se reinstala en «extensions». Sus funciones siguen en el esquema «net».
drop extension if exists pg_net;
create extension if not exists pg_net schema extensions;

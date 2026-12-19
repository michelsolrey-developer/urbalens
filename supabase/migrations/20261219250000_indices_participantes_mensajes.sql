-- Rendimiento: índices para las claves ajenas de participante en agency_messages.
-- El portal filtra los mensajes por carril (lane_participant_id) y la bandeja
-- cruza el autor; sin índice, cada consulta recorre todos los mensajes del caso
-- y borrar un participante obliga a recorrer la tabla entera.
create index if not exists agency_messages_lane_participant_idx
  on public.agency_messages (lane_participant_id);
create index if not exists agency_messages_author_participant_idx
  on public.agency_messages (author_participant_id);

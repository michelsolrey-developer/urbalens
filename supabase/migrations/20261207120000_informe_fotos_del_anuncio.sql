-- Lo que la IA ve en las fotos del anuncio que sube quien pidió el informe. Las fotos no se guardan: solo lo que se ve.
alter table public.reports add column if not exists photo_review jsonb;

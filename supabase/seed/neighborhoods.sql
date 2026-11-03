-- Barrios del explorador. Valores ILUSTRATIVOS (metrics_source = 'ilustrativo')
-- hasta que la ingesta los sustituya por datos de ruido, pisos turísticos, equipamientos y precios reales.
insert into public.neighborhoods (id, name, district, grid_col, grid_row, metrics, metrics_source) values
 (1,'Sarrià','Sarrià-Sant Gervasi',0,1,'{"noise_night_db":44,"tourist_pct":0.5,"green":9,"schools":9,"transit":6,"buy_eur_m2":6400,"rent_eur_m2":19.5}','ilustrativo'),
 (2,'Sant Gervasi','Sarrià-Sant Gervasi',1,1,'{"noise_night_db":49,"tourist_pct":1.5,"green":7,"schools":9,"transit":8,"buy_eur_m2":6100,"rent_eur_m2":19.8}','ilustrativo'),
 (3,'Gràcia','Gràcia',2,1,'{"noise_night_db":55,"tourist_pct":6.5,"green":5,"schools":8,"transit":9,"buy_eur_m2":5300,"rent_eur_m2":20.4}','ilustrativo'),
 (4,'Horta','Horta-Guinardó',3,0,'{"noise_night_db":45,"tourist_pct":0.3,"green":9,"schools":7,"transit":6,"buy_eur_m2":3500,"rent_eur_m2":15.2}','ilustrativo'),
 (5,'Nou Barris','Nou Barris',4,1,'{"noise_night_db":47,"tourist_pct":0.2,"green":7,"schools":6,"transit":7,"buy_eur_m2":2700,"rent_eur_m2":13.6}','ilustrativo'),
 (6,'Les Corts','Les Corts',0,2,'{"noise_night_db":48,"tourist_pct":1.0,"green":7,"schools":8,"transit":8,"buy_eur_m2":5200,"rent_eur_m2":18.4}','ilustrativo'),
 (7,'Sants','Sants-Montjuïc',1,2,'{"noise_night_db":53,"tourist_pct":2.0,"green":5,"schools":7,"transit":9,"buy_eur_m2":4100,"rent_eur_m2":17.6}','ilustrativo'),
 (8,'Sant Antoni','Eixample',2,2,'{"noise_night_db":56,"tourist_pct":7.5,"green":4,"schools":7,"transit":9,"buy_eur_m2":5200,"rent_eur_m2":20.9}','ilustrativo'),
 (9,'Eixample','Eixample',3,2,'{"noise_night_db":57,"tourist_pct":8.0,"green":3,"schools":8,"transit":10,"buy_eur_m2":5900,"rent_eur_m2":21.5}','ilustrativo'),
 (10,'El Clot','Sant Martí',4,2,'{"noise_night_db":51,"tourist_pct":1.5,"green":6,"schools":7,"transit":8,"buy_eur_m2":4300,"rent_eur_m2":18.0}','ilustrativo'),
 (11,'Poble-sec','Sants-Montjuïc',1,3,'{"noise_night_db":54,"tourist_pct":6.0,"green":7,"schools":6,"transit":8,"buy_eur_m2":4300,"rent_eur_m2":18.6}','ilustrativo'),
 (12,'Barceloneta','Ciutat Vella',3,3,'{"noise_night_db":58,"tourist_pct":12.0,"green":6,"schools":5,"transit":7,"buy_eur_m2":5600,"rent_eur_m2":22.8}','ilustrativo'),
 (13,'Poblenou','Sant Martí',4,3,'{"noise_night_db":50,"tourist_pct":3.0,"green":8,"schools":7,"transit":8,"buy_eur_m2":5300,"rent_eur_m2":19.9}','ilustrativo')
on conflict (id) do update set metrics = excluded.metrics, grid_col = excluded.grid_col, grid_row = excluded.grid_row;

insert into public.rent_index (neighborhood_id, period, eur_m2, source)
select id, '2026-ilustrativo', round(((metrics->>'rent_eur_m2')::numeric * 0.92), 2), 'ilustrativo' from public.neighborhoods
on conflict do nothing;

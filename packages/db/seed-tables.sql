-- Zal stollari (namunaviy zal). Admin paneldan o'zgartiriladi.
insert into dining_tables (label, number, seats, zone, shape, pos_x, pos_y) values
  ('№1', 1, 2, 'window', 'round', 12, 17),
  ('№2', 2, 2, 'window', 'round', 27, 17),
  ('№3', 3, 4, 'window', 'rect', 44, 18),
  ('№4', 4, 4, 'sofa', 'rect', 9, 50),
  ('№5', 5, 6, 'sofa', 'rect', 9, 80),
  ('№6', 6, 4, 'center', 'round', 30, 50),
  ('№7', 7, 6, 'center', 'round', 48, 56),
  ('№8', 8, 2, 'center', 'round', 31, 82),
  ('№9', 9, 2, 'terrace', 'round', 81, 16),
  ('№10', 10, 4, 'terrace', 'round', 83, 42),
  ('№11', 11, 8, 'private', 'rect', 82, 82)
on conflict (number) do update set seats = excluded.seats, zone = excluded.zone, shape = excluded.shape, pos_x = excluded.pos_x, pos_y = excluded.pos_y;

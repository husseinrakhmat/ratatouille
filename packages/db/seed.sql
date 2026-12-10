-- Demo menyu (faqat sinov uchun). Supabase SQL Editor'da yoki: psql "$DATABASE_URL" -f seed.sql
insert into public.menu_categories (slug, name, position) values
  ('milliy', '{"uz":"Milliy taomlar","uz-Cyrl":"Миллий таомлар","ru":"Национальные блюда","en":"Uzbek classics"}', 1),
  ('evropa', '{"uz":"Yevropa oshxonasi","uz-Cyrl":"Европа ошхонаси","ru":"Европейская кухня","en":"European"}', 2)
on conflict (slug) do nothing;

insert into public.menu_items (category_id, slug, name, description, price, position)
select c.id, v.slug, v.name::jsonb, v.description::jsonb, v.price, v.position
from (values
  ('milliy', 'osh', '{"uz":"Toshkent oshi","uz-Cyrl":"Тошкент оши","ru":"Ташкентский плов","en":"Tashkent plov"}', '{"uz":"Qazi va bedana tuxumi bilan","ru":"С кази и перепелиным яйцом","en":"With kazi and quail egg"}', 45000, 1),
  ('milliy', 'lagmon', '{"uz":"Lag''mon","uz-Cyrl":"Лағмон","ru":"Лагман","en":"Lagman"}', '{"uz":"Qo''lda cho''zilgan ugra","ru":"Тянутая вручную лапша","en":"Hand-pulled noodles"}', 38000, 2),
  ('milliy', 'manti', '{"uz":"Manti","uz-Cyrl":"Манти","ru":"Манты","en":"Manti"}', null, 32000, 3),
  ('evropa', 'ratatouille', '{"uz":"Ratatuy","uz-Cyrl":"Рататуй","ru":"Рататуй","en":"Ratatouille"}', '{"uz":"Provans sabzavotlari, pechda","ru":"Овощи по-провански, запечённые","en":"Baked Provençal vegetables"}', 52000, 1),
  ('evropa', 'cezar', '{"uz":"Sezar salati","uz-Cyrl":"Сезар салати","ru":"Салат Цезарь","en":"Caesar salad"}', null, 36000, 2)
) as v(cat, slug, name, description, price, position)
join public.menu_categories c on c.slug = v.cat
on conflict (slug) do nothing;

import type { BlogCategory, BlogFeed } from '@ratatouille/shared';
import type { LocalizedText } from '@ratatouille/shared/i18n';
import { dishImage } from '~/data/showcase';

export interface Article {
  slug: string;
  category: BlogCategory;
  image: string;
  date: string; // YYYY-MM-DD, Toshkent vaqti
  minutes: number;
  author: string;
  title: LocalizedText;
  excerpt: LocalizedText;
  body: LocalizedText[];
}
export interface Chef {
  id: string;
  name: string;
  role: LocalizedText;
  quote: LocalizedText;
  image: string;
  thumb: string;
}

const tashkentDate = (iso: string) => new Date(new Date(iso).getTime() + 5 * 3600_000).toISOString().slice(0, 10);

/** Blog: nashr qilingan maqolalar va oshpazlar so'zi — admin panelning "Blog" sahifasida yoziladi. */
export function useBlog() {
  const { public: config } = useRuntimeConfig();
  const { data, status } = useFetch<BlogFeed>('/blog', { baseURL: config.apiUrl, key: 'blog', default: () => ({ posts: [], chefs: [] }) });
  const posts = computed<Article[]>(() =>
    (data.value?.posts ?? []).map((p) => ({
      slug: p.slug,
      category: p.category,
      image: p.imageUrl ?? dishImage(p.dishSlug ?? ''),
      date: tashkentDate(p.publishedAt ?? new Date().toISOString()),
      minutes: p.minutes,
      author: p.author,
      title: p.title,
      excerpt: p.excerpt,
      body: p.body,
    })),
  );
  const chefs = computed<Chef[]>(() =>
    (data.value?.chefs ?? []).map((c) => ({
      id: c.id,
      name: c.name,
      role: c.role,
      quote: c.quote,
      image: c.imageUrl ?? dishImage(c.dishSlug ?? ''),
      thumb: c.imageUrl ?? dishImage(c.dishSlug ?? '', true),
    })),
  );
  return { posts, chefs, status };
}

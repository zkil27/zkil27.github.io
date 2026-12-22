/**
 * Server-only project views for every page: the content entry plus resolved screenshot URLs
 * (WebP, at most 2048px on the long side, a 1280px phone variant, an optional tall full.webp up
 * to 4096px for hover scrolling) and the real repo snippets, highlighted at build time with Shiki
 * (github-dark, tuned to the Two Worlds tokens).
 */
import { getCollection, type CollectionEntry } from 'astro:content';
import { getImage } from 'astro:assets';
import type { ImageMetadata } from 'astro';
import { createHighlighter, type Highlighter } from 'shiki';
import { media } from '../lib/media';
import { accent } from '../lib/text';

export type World = 'design' | 'code';
export interface Tex {
  src: string;
  sm: string;
  w: number;
  h: number;
}
export interface Snippet {
  file: string;
  lang: string;
  title: string;
  start: number;
  end: number;
  url?: string;
  html: string;
  /** per line: [text, colour] runs, for the canvas code panel */
  lines: [string, string][][];
}
export interface ProjectView {
  slug: string;
  href: string;
  order: number;
  title: string;
  tagline: string;
  taglineHtml: string;
  year: number;
  role: string;
  org?: string;
  world: World;
  /** has both disciplines: also gets a twin stop in the other world */
  both: boolean;
  stack: string[];
  summary: string;
  repo?: string;
  alt: string;
  coverImg?: ImageMetadata;
  cover?: Tex;
  full?: Tex;
  /** the second screenshot, shown on the twin panel */
  second?: Tex;
  secondAlt?: string;
  snippets: Snippet[];
  entry: CollectionEntry<'work'>;
}

const snippetFiles = import.meta.glob<{ default: { repo: string | null; snippets: (Omit<Snippet, 'html' | 'lines' | 'url'> & { code: string })[] } }>('./snippets/*.json', {
  eager: true,
});

/* github-dark, tuned: base text and comments take the Code world's fg and fg-2, function names take lavender */
const RETONE: Record<string, string> = { '#e1e4e8': '#eceae6', '#6a737d': '#9a978f', '#b392f0': '#b79cff' };
const tone = (c?: string) => (c ? (RETONE[c.toLowerCase()] ?? c) : '#eceae6');
export const CODE_BG = '#141418';

let hl: Promise<Highlighter> | null = null;
const highlighter = () => (hl ??= createHighlighter({ themes: ['github-dark'], langs: ['ts', 'tsx', 'js', 'php', 'json', 'sql'] }));

async function snippetsFor(slug: string): Promise<{ repo?: string; list: Snippet[] }> {
  const file = snippetFiles[`./snippets/${slug}.json`]?.default;
  if (!file) return { list: [] };
  const h = await highlighter();
  const repo = file.repo ?? undefined;
  const list = file.snippets.map((s) => {
    const lang = h.getLoadedLanguages().includes(s.lang) ? s.lang : 'ts';
    const { tokens } = h.codeToTokens(s.code ?? '', { lang: lang as 'ts', theme: 'github-dark' });
    const lines = tokens.map((line) => line.map((t) => [t.content, tone(t.color)] as [string, string]));
    const html = h
      .codeToHtml(s.code ?? '', { lang, theme: 'github-dark' })
      .replace(/background-color:#24292e;?/i, `background-color:${CODE_BG};`)
      .replace(/color:(#[0-9a-f]{6})/gi, (_m, c: string) => `color:${tone(c)}`);
    return { ...s, lang, lines, html, url: repo ? `${repo}/blob/HEAD/${s.file}#L${s.start}-L${s.end}` : undefined };
  });
  return { repo, list };
}

async function tex(img?: ImageMetadata, maxH = 2048): Promise<Tex | undefined> {
  if (!img) return undefined;
  const long = Math.max(img.width, img.height);
  // the long side is at most 2048 (a tall full-page shot may reach 4096 tall)
  const scale = img.height > img.width ? Math.min(1, maxH / img.height, 2048 / img.width) : Math.min(1, 2048 / long);
  const width = Math.round(img.width * scale);
  const [big, sm] = await Promise.all([
    getImage({ src: img, width, format: 'webp', quality: 82 }),
    getImage({ src: img, width: Math.min(width, 1280), format: 'webp', quality: 78 }),
  ]);
  return { src: big.src, sm: sm.src, w: width, h: Math.round(img.height * scale) };
}

let cache: Promise<ProjectView[]> | null = null;
export function getProjects() {
  return (cache ??= (async () => {
    const work = (await getCollection('work')).sort((a, b) => a.data.order - b.data.order);
    return Promise.all(
      work.map(async (entry): Promise<ProjectView> => {
        const d = entry.data;
        const coverImg = media(d.cover);
        const fullImg = media(d.cover.replace(/cover(\.[a-z]+)?$/, 'full$1'));
        const secondImg = media(d.gallery[0]?.src);
        const { repo, list } = await snippetsFor(entry.id);
        return {
          slug: entry.id,
          href: `/work/${entry.id}`,
          order: d.order,
          title: d.title,
          tagline: d.tagline,
          taglineHtml: accent(d.tagline),
          year: d.year,
          role: d.role,
          org: d.org,
          world: d.world,
          both: d.disciplines.includes('design') && d.disciplines.includes('code'),
          stack: d.stack,
          summary: d.summary,
          repo: d.repo ?? repo,
          alt: `${d.title}: cover screenshot`,
          coverImg,
          cover: await tex(coverImg),
          full: await tex(fullImg, 4096),
          second: await tex(secondImg),
          secondAlt: d.gallery[0]?.alt,
          snippets: list,
          entry,
        };
      }),
    );
  })());
}

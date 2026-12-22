import { defineCollection, z } from 'astro:content';
import { glob } from 'astro/loaders';

/** Image paths are relative to src/assets/media/ (see src/lib/media.ts). A missing file renders an honest placeholder. */
const shot = z.object({
  src: z.string(),
  alt: z.string(),
  caption: z.string().optional(),
  size: z.enum(['s', 'm', 'l']).default('m'),
  kind: z.string().optional(), // retired (print/cutout from an earlier direction); kept in the data, rendered nowhere
});

const work = defineCollection({
  loader: glob({ pattern: '**/*.mdx', base: './src/content/work' }),
  schema: z.object({
    order: z.number(),
    title: z.string(),
    /** one line; may mark one accent word as *word* (serif italic) */
    tagline: z.string(),
    year: z.number(),
    role: z.string(),
    org: z.string().optional(),
    disciplines: z.array(z.enum(['design', 'code'])).min(1),
    /** the primary world: where its panel hangs in the flight, and the case page's colours.
        A project with both disciplines also gets a twin stop in the other world. */
    world: z.enum(['design', 'code']),
    summary: z.string(),
    stack: z.array(z.string()),
    cover: z.string(),
    gallery: z.array(shot).default([]),
    /** the five process stages, rendered as the pinned horizontal strip on the case study */
    anatomy: z.object({
      brief: z.string(),
      system: z.string(),
      interface: z.string(),
      code: z.string(),
      ship: z.string(),
    }),
    stats: z.array(z.object({ metric: z.string(), value: z.string(), source: z.string() })),
    repo: z.string().url().optional(),
    note: z.string().optional(),
    // retired fields from earlier directions: kept in the data, rendered nowhere
    id: z.string().optional(),
    tracks: z.string().optional(),
    channel: z.enum(['design', 'code', 'both']).optional(),
    ledes: z.object({ design: z.string().optional(), code: z.string().optional() }).optional(),
    scene: z.string().optional(),
    stock: z.string().optional(),
    knockout: z.number().optional(),
    media: z.object({ video: z.string().optional(), poster: z.string().optional() }).optional(),
    synthetic: z.boolean().optional(),
  }),
});

export const collections = { work };

import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { basicSchema, dutySchema } from './lib/schema';

export const collections = {
  duties: defineCollection({
    loader: glob({ pattern: '*.yaml', base: './src/content/duties' }),
    schema: dutySchema,
  }),
  basics: defineCollection({
    loader: glob({ pattern: '*.yaml', base: './src/content/basics' }),
    schema: basicSchema,
  }),
};

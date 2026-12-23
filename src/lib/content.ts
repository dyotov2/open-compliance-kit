import { getCollection } from 'astro:content';

const sorted = <T extends { order: number }>(list: { data: T }[]) => list.map((e) => e.data).sort((a, b) => a.order - b.order);
export const allDuties = async () => sorted(await getCollection('duties'));
export const allBasics = async () => sorted(await getCollection('basics'));

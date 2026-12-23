import type { APIRoute } from 'astro';
import { allDuties } from '../../lib/content';
import { toCsv, toProbo, toXlsx } from '../../lib/exports';
import { langs } from '../../lib/schema';

export const getStaticPaths = async () => {
  const duties = await allDuties();
  return langs.flatMap((lang) => [
    { params: { file: `probo-zks-${lang}.json` }, props: { body: JSON.stringify(toProbo(duties, lang), null, 2) } },
    { params: { file: `zks-${lang}.csv` }, props: { body: toCsv(duties, lang) } },
    { params: { file: `zks-${lang}.xlsx` }, props: { body: toXlsx(duties, lang) } },
  ]);
};
export const GET: APIRoute = ({ props }) => new Response(props.body);

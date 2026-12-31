import type { APIRoute } from 'astro';
import { allDuties } from '../../../src/lib/content';
import { proboFile } from '../../../src/lib/exports';
import { langs } from '../../../src/lib/schema';

/** The file the start page adds to Probo. The same one is on the public website. */
export const getStaticPaths = async () => {
  const duties = await allDuties();
  return langs.map((lang) => ({ params: { file: `${lang}.json` }, props: { body: proboFile(duties, lang) } }));
};
export const GET: APIRoute = ({ props }) => new Response(props.body);

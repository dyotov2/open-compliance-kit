// Prints the first message, or the follow-up, exactly as the start page builds it.
//   node deploy/test/message.mjs bg|en RESULT|follow-up
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import { yaml } from '../../yaml-plugin.mjs';

const [lang, result] = process.argv.slice(2);
const root = fileURLToPath(new URL('../..', import.meta.url));
const vite = await createServer({ root, configFile: false, plugins: [yaml()], logLevel: 'error', server: { middlewareMode: true, ws: false } });
const { buildMessage, followUp } = await vite.ssrLoadModule('/src/lib/message.ts');
console.log(result === 'follow-up' ? followUp(lang) : buildMessage({ lang, result, basics: [] }));
await vite.close();

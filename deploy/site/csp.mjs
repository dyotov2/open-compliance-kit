// Prints the nginx Content-Security-Policy line for a built site.
// Only files from the same site may load. Inline scripts and styles that Astro
// itself wrote into the pages are allowed one by one, by their hash.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';

const root = process.argv[2];
const scripts = new Set();
const styles = new Set();
const hash = (text) => `'sha256-${createHash('sha256').update(text).digest('base64')}'`;

for (const file of readdirSync(root, { recursive: true })) {
  if (!file.endsWith('.html')) continue;
  const html = readFileSync(`${root}/${file}`, 'utf8');
  for (const [, attributes, body] of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
    if (!/\bsrc=/.test(attributes) && body) scripts.add(hash(body));
  }
  for (const [, body] of html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)) styles.add(hash(body));
  if (/<[^>]+\s(style|on[a-z]+)="/i.test(html)) {
    console.error(`Warning: ${file} has a style or on... attribute, which the policy blocks.`);
  }
}

const policy = [
  "default-src 'self'",
  ["script-src 'self'", ...scripts].join(' '),
  ["style-src 'self'", ...styles].join(' '),
  "img-src 'self' data:",
  "font-src 'self' data:",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ');
console.log(`add_header Content-Security-Policy "${policy}" always;`);

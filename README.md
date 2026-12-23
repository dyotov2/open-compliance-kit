# Open Compliance Kit

A free guide to the Bulgarian Cybersecurity Act (Закон за киберсигурност) for companies with small budgets.
It is general information and not legal advice. It is a draft until a legal review is recorded.

| Command | What it does |
|---|---|
| `npm install` | Installs the tools |
| `npm run dev` | Runs the site on this computer |
| `npm test` | Tests the rules and the content |
| `npm run e2e` | Tests the pages in a browser |
| `npm run build` | Builds the site into `dist/` |
| `npm run check:release` | Lists what still blocks a public launch |

Legal text lives in `src/content`, questions in `src/data`, and the decision rules in `src/lib/assess.ts`.

To launch, follow `docs/launch-checklist.md`. Every month, follow `docs/monthly-check.md`.

Code is under the MIT licence. Content is under CC BY 4.0.

# Monthly check

## The law

1. Open both acts in `docs/legal-sources.md` and compare the latest amendment with the edition recorded there.
2. Search the State Gazette for changes to the Cybersecurity Act, and for ordinances under Art. 3(2) and 3(3).
3. If nothing changed, update `lastReview` in `src/config/site.ts` and the dates in `docs/legal-sources.md`.
4. If something changed, update the affected files in `src/content` and `src/data`, set `approved: false` on them, and update `edition`.
5. Run `npm test`, `npm run e2e` and `npm run check:release`.

## Probo

1. Read the new releases and the [security notices](https://github.com/getprobo/probo/security/advisories) since the version in `deploy/probo/Dockerfile`.
2. If there is a security fix or something our customers need, follow "Updating Probo for everyone" in `deploy/railway-template.md`.
3. Check whether Postgres 18 and Chrome have newer images.

The site warns its visitors by itself when `lastReview` is more than six months old.

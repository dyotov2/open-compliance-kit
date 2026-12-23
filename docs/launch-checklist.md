# Before the public launch

`npm run check:release` checks the first four. The rest need a person.

- [ ] Dimitar has approved all 26 duties. Set `approved: true` in each file.
- [ ] A Bulgarian lawyer has reviewed the kit. Record it as `legalReview` in `src/config/site.ts`.
- [ ] The final name is chosen. Change `name` in `src/config/site.ts`, the README and `LICENSE-CONTENT`.
- [ ] The law was checked in the last six months. Update `lastReview`.
- [ ] If the ordinance applies to newly covered companies, its duties are added.
- [ ] Dimitar has checked the ISO 27001 numbers against the standard.
- [ ] Dimitar has approved the About page text.
- [ ] Three people from small companies have used the check without help.
- [ ] Both framework files import into the current Probo version.
- [ ] The Railway template works from start to finish with a new Railway and Supabase account.
- [ ] Hosting is chosen, and its access logs are covered by the privacy text on the About page.
- [ ] Dimitar has said to go ahead. Then set `status: 'public'`.

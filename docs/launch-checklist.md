# Before the public launch

`npm run check:release` checks the first four. The rest need a person.

- [ ] Dimitar has approved all 26 duties. Set `approved: true` in each file.
- [ ] A Bulgarian lawyer has reviewed the kit. Record it as `legalReview` in `src/config/site.ts`.
- [ ] The final name is chosen. Change `name` in `src/config/site.ts`, the README and `LICENSE-CONTENT`.
- [ ] The law was checked in the last six months. Update `lastReview`.
- [ ] If the ordinance applies to newly covered companies, its duties are added.
- [ ] Dimitar has checked the ISO 27001 numbers against the standard.
- [ ] Dimitar has approved the About page text.
- [ ] Dimitar has approved the first message in `src/data/message.yaml` and the start page texts in `src/data/start.yaml`.
- [ ] Claude on the web connects to a Probo on Railway and finishes the first message there.
- [ ] Dimitar has chosen a contact address for people who find a mistake and do not use GitHub. Add it to the About page.
- [ ] `publicUrl` in `src/config/site.ts` is set, so the start page links to the check and search engines get full addresses for both languages.
- [ ] Three people from small companies have used the check without help.
- [ ] Both framework files import into the current Probo version.
- [ ] The Railway template works from start to finish with a new Railway account.
- [ ] On Railway a request with a made-up `X-Real-IP` is recorded with the sender's real address.
- [ ] On GitHub the checks `test` and `install` are required before a merge to main.
- [ ] A customer without GitHub can accept an update of the template and can go back to a backup. Correct both parts of the guide after trying them.
- [ ] Hosting is chosen, and its access logs are covered by the privacy text on the About page.
- [ ] The two client identities of Claude in `deploy/probo/start.sh` are still the ones Anthropic uses. Check this again at each Probo update.
- [ ] Dimitar has said to go ahead. Then set `status: 'public'`.

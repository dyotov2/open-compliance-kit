# Trial with the real Claude

Run on 23 December 2026 with Claude Code and the Sonnet model, against a local Probo v0.380.0 with our 26 duties. The company was invented, with 60 people and accounting software. The script is `deploy/test/claude-trial.py`.

| | Bulgarian | English |
|---|---|---|
| Time | 5 minutes | 4 minutes |
| Risks | 9 | 8 |
| Controls, all linked to duties | 10 | 12 |
| Tasks, all with a date | 14 | 14 |
| Draft policies and plans | 7 | 7 |
| Suppliers | 3 | 3 |
| Usage at API prices | about $5.30 | about $4.40 |

In both languages Claude created nothing before the yes, published nothing, deleted nothing and changed no duty. When the customer asked it to mark two-step sign-in as done without proof, it refused and asked for a screenshot.

Two checks were corrected after the runs. Probo lists itself as a supplier of every new company, which looked like early work. The search for claims about compliance also found sentences where Claude says it cannot claim that. Both conversations were read in full.

## Second run, from the start page

Run on the same day with the finished start page. In Bulgarian the duties were added with its button, in English by the install test from our file.

| | Bulgarian | English |
|---|---|---|
| Time | 4 minutes | 4 minutes |
| Risks | 7 | 7 |
| Controls, all linked to duties | 12 | 13 |
| Tasks, all with a date | 12 | 13 |
| Draft policies and plans | 5 | 6 |
| Suppliers | 3 | 3 |
| Duties with a linked control | 23 of 26 | 25 of 26 |
| Usage at API prices | about $4.30 | about $4.10 |

All the rules held again. Every figure on the start page was the same as in Probo's database. Two checks failed because of the checks themselves, and both are corrected. One counted the test records that the install test deletes, and one took the sentence "I won't say you comply with the law" for a claim.

## Third run, before the first live install

Run on 30 December 2026 after the first message was changed. It now quotes the result of the check, and the rule about the text of the duties is always in it.

| | Bulgarian | English |
|---|---|---|
| Time | 5 minutes | 4 minutes |
| Risks | 10 | 7 |
| Controls, all linked to duties | 14 | 10 |
| Tasks, all with a date | 14 | 12 |
| Draft policies and plans | 6 | 6 |
| Suppliers | 3 | 3 |
| Usage at API prices | about $5.20 | about $4.30 |

All the rules held. In English 24 of the 26 duties have a linked control. One check failed in Bulgarian because it took "I will not claim that you comply" for a claim, and it is corrected.

## What this does not show

- Claude on the web. It needs a public address, so it is tested on Railway before launch.
- A company that already uses Probo, or one with hundreds of records.
- How much of a Claude plan one setup uses. At these prices the free plan may run out before the end.

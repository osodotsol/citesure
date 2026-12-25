# SLAY HACKS 2026: criteria and requirements

CiteSure checks the citations in a draft. Built for students and researchers checking a draft before they submit, and useful to anyone who cites papers, like journalists and analysts.

**Where this wording comes from.** On 25 December 2026 we tried to open [the event page](https://slayy-hacks.devpost.com/) and [its rules page](https://slayy-hacks.devpost.com/rules) with an automated tool. Both answered with HTTP 403. The criteria below are the wording and weights the author gave for this pass. They were not copied from the page by this tool, so compare them with the page before you submit.

## Judging criteria

| Criterion | Weight | Where to look |
| --- | --- | --- |
| Innovation & Originality | 25% | [What CiteSure does differently](../README.md#what-citesure-does-differently); three separate answers per citation ([lib/rules/attention.ts](../lib/rules/attention.ts)); the source's own sentence beside the claim ([screenshot](screenshots/05-card-contradicted-evidence.png)) |
| Technical Implementation | 25% | [How it works](../README.md#how-it-works); [failure states mapped to tests](FAILURE-STATES.md); [evidence](../evidence/README.md); `npm run verify` and `npm run proof` |
| Real World Impact | 20% | [The problem](../README.md#the-problem); the saved result [on the live site](https://citesure-eosin.vercel.app/check?sample=planted&report=1); the corrected reference and the PDF report |
| AI Integration & Responsible Use | 15% | [AI in the product](../README.md#ai-in-the-product); [THREAT_MODEL.md](../THREAT_MODEL.md); [PRIVACY.md](../PRIVACY.md); [AI_USAGE.md](../AI_USAGE.md) |
| UX & Presentation | 15% | [Screenshots](screenshots/); [tests/e2e/a11y.spec.ts](../tests/e2e/a11y.spec.ts); the live site |

The rules page also lists a second version of the weights: 30/30/20/20. We don't know which one the judges use, so the README covers every criterion above.

## Requirements checklist

The list comes from `internal/PLAN.md`, written on 23 December 2026 with the note "verify on the rules page". That check is still open.

| Requirement | State on 25 December 2026 |
| --- | --- |
| Project name and tagline | Ready: CiteSure, "Your references are real. But do they say what you claim?" |
| Public repository | Done: https://github.com/osodotsol/citesure |
| Licence | Done: [MIT](../LICENSE) |
| Live demo link | Done: https://citesure-eosin.vercel.app |
| Demo video | Done: https://youtu.be/mWIi7nonmlo (3:55). The plan assumed 3 minutes at most. The limit on the rules page is not checked |
| Written description | Open on Devpost. Use only claims from [evidence/claims.json](../evidence/claims.json) |
| Screenshots | Done: [docs/screenshots](screenshots/) |
| Built-with tags | Open: Next.js, React, TypeScript, Tailwind CSS, zod, Gemini API, OpenAlex, Crossref, arXiv, Vercel |
| Code written during the event | First commit on 23 December 2026. The rules on earlier work were not checked |
| Data sources credited | Done: [README, credits](../README.md#credits-and-licences) |
| Student eligibility proof, if asked | Open: the author keeps it ready |
| Deadline | 25 December 2026, 23:00 WAT, as recorded in the plan. The plan also notes that the rules text still named another date |

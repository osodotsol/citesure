# Audit before the documentation pass

Made on 25 December 2026 at commit `07113f4`, before anything below was written. "After" was filled in at the end of the same pass.

| Item | Before | What was missing | After |
| --- | --- | --- | --- |
| Judging criteria on file | Missing | No file. The event page answers 403 to our tool | Done with a gap: [hackathon.md](hackathon.md) uses criteria given by the author. The event page was not read |
| Screenshots | Missing | None in the repository | Done: 10 pictures of the live site, saved results only, and 2 text captures |
| Social preview image | Partly | Only the generated link preview (1200x630) | Done: `docs/social-preview.png`, 1280x640 |
| `npm run verify`: short step lines | Partly | It worked, but printed one line for each number | Done. `--details` still prints each number |
| `npm run verify:tamper` | Missing | Only unit tests changed evidence on purpose | Done, with tests |
| `npm run proof` | Missing | | Done: 12 classes, with tests |
| Claims ledger | Missing | | Done: `evidence/claims.json`, checked by `verify` |
| README: promise, link bar, badges | Partly | The live link was missing. No test count | Done |
| README: problem with dated cases | Partly | One case, no scenario | Done |
| README: rules in a code block, features | Missing | | Done |
| README: judges' path | Partly | Link missing, no expected results | Done |
| README: results table | Partly | Long table by claim, with working runs beside the final run | Done |
| README: tested behaviour with test names | Missing | | Done |
| README: criteria map | Missing | | Done |
| README: diagram and one citation's path | Partly | A numbered list only | Done |
| README: comparison with other tools | Partly | Two tools in prose | Done |
| README: Citation Lab | Partly | A table of samples without links to the app | Done |
| README: AI in the product | Partly | In `AI_USAGE.md` only | Done |
| README: engineering decisions | Partly | Short list | Done |
| README: honesty table | Missing | | Done |
| README: limits, privacy, principles | Partly | No privacy claim, no principles | Done |
| README: run it, layout, costs, credits | Partly | No layout, no credits, no expected output | Done |
| `JUDGES.md` | Partly | Links were missing, old button names | Done. The video link comes later |
| `REPRODUCE.md` | Missing | | Done |
| `PRIVACY.md` | Missing | Spread over `SECURITY.md` and the site | Done |
| `THREAT_MODEL.md` | Missing | | Done |
| `evidence/README.md` | Partly | The final run had no row in the file table | Done |
| `docs/README.md` index | Missing | | Done |
| `.env.example` holds names only | Not checked | Agents may not open `.env*` files here | Not checked. A person has to open the file |
| `LICENSE` | Done | MIT, with the author's full name | Done: holder is now `osodotsol` |
| `license` in `package.json` | Missing | | Done |
| `templates/` | Missing | | Done |
| `docs/DEPLOY.md` | Partly | Says nothing is deployed, but the site is live | Done: it says the site is live, and which steps are not recorded as done |

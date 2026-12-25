# Deploy to Vercel

The site is live at https://citesure-eosin.vercel.app. The steps below are for a new deployment. For the live site, step 5 and the Firewall rule under "Before you share the link" are not recorded as done.

The free Hobby plan is enough: it allows functions to run for 300 s, which [vercel.json](../vercel.json) sets for `/api/runs`.

1. Push this repository to GitHub.
2. In Vercel, choose **Add New → Project** and import the repository. Keep the detected Next.js settings.
3. Before the first deploy, add these under **Environment Variables**. Tick **Sensitive**, and never give a name the `NEXT_PUBLIC_` prefix, which would send the value to browsers.

   | Name | Needed | Used for |
   | --- | --- | --- |
   | `GEMINI_API_KEY` | Yes | Judging claim support |
   | `OPENALEX_API_KEY` | Yes | Paper lookup and abstracts |
   | `CROSSREF_MAILTO` | Recommended | An email address sent to Crossref with each lookup, for its faster pool |
   | `GEMINI_MODELS` | No | Comma-separated models to use instead of the built-in list |
   | `S2_API_KEY` | No | Semantic Scholar lookups |
   | `LIVE_RUNS` | No | `off` stops all live checks. Saved samples keep working |
   | `RATE_RUNS_PER_HOUR` | No | Runs per visitor in an hour. Default 6 |
   | `RATE_CITATIONS_PER_RUN` | No | Citations in one run. Default 40, which is also what the browser sends at a time, so a lower value refuses longer drafts |
   | `RATE_RUNS_PER_DAY` | No | Runs per server instance in a day (UTC). Default 300 |
   | `RATE_PARSES_PER_HOUR` | No | Drafts one visitor can have read in an hour. Default 30 |

4. Deploy, then open `/check`, load a sample, and run one short pasted draft.
5. In **Logs**, check that lines hold only codes and timings, never draft text. Also open one `/api/runs` request and look at **Outgoing Requests**: if it shows search terms, reference titles from drafts are kept there for as long as your plan keeps logs, and the wording on the How it works page should say so.

## Before you share the link

The limits above are kept in memory. Vercel can run several instances at once, each counts separately, and a new one starts from zero. Someone determined could still use up your Gemini and OpenAlex allowance. Before you make the site public:

1. In the project's **Firewall** settings, add a rule that rate-limits `POST` requests whose path starts with `/api/` by IP address. Check that your plan includes it.
2. Until that rule is on, keep the site behind **Settings → Deployment Protection**.
3. If the allowance runs low, set `LIVE_RUNS` to `off` and redeploy.


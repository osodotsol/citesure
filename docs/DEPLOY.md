# Deploy to Vercel

Nothing is deployed yet. The free Hobby plan is enough: it allows functions to run for 300 s, which [vercel.json](../vercel.json) sets for `/api/runs`.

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

4. Deploy, then open `/check`, load a sample, and run one short pasted draft.
5. In **Logs**, check that lines hold only codes and timings, never draft text.

There is no per-visitor rate limit yet, so anyone with the link can use up your Gemini and OpenAlex allowance. Keep the preview behind **Settings → Deployment Protection** until that is built.


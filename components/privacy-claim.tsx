/** The wording is fixed. tests/contract/privacy.test.ts must pass for it to be shown. */
export const PRIVACY_CLAIM =
  "CiteSure does not store your draft. It is held in memory while the check runs. Not covered: Google may use citing sentences sent to the Gemini free tier; Vercel keeps standard request logs (URL, status) that do not contain your draft.";

export function PrivacyClaim() {
  return (
    <div className="space-y-2" data-testid="privacy-claim">
      <p>{PRIVACY_CLAIM}</p>
      <p>
        Titles from your reference list are sent to paper databases as search terms. Vercel can also list
        the requests our server makes, and we don’t know whether that list includes the search terms.
      </p>
    </div>
  );
}

import { REPO_URL } from "@/components/links";

export function SiteFooter() {
  return (
    <footer className="site-footer border-t border-border bg-background">
      <p className="mx-auto w-full max-w-6xl px-4 py-6 text-sm text-muted-foreground sm:px-6">
        Built for SLAY HACKS 2026 ·{" "}
        <a href={REPO_URL} className="rounded-sm underline underline-offset-4">
          Source on GitHub
        </a>{" "}
        · Data from OpenAlex, Crossref and arXiv
      </p>
    </footer>
  );
}

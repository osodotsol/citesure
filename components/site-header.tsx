import Link from "next/link";
import { REPO_URL } from "@/components/links";
import { LogoMark } from "@/components/logo-mark";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const linkClass =
  "rounded-sm text-sm text-muted-foreground underline-offset-4 transition-colors hover:text-foreground hover:underline";

export function SiteHeader() {
  return (
    <header className="site-header border-b border-border bg-background">
      <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 py-2.5 sm:px-6">
        <Link
          href="/"
          aria-label="CiteSure home"
          className="flex items-center gap-2 rounded-sm font-serif text-xl font-semibold tracking-tight text-foreground"
        >
          <LogoMark className="size-6 shrink-0" />
          CiteSure
        </Link>
        <nav aria-label="Main" className="flex flex-wrap items-center gap-x-4 gap-y-2 sm:gap-x-6">
          <Link href="/how-it-works" className={linkClass}>
            How it works
          </Link>
          <Link href="/proof" className={linkClass}>
            Proof
          </Link>
          <a href={REPO_URL} className={linkClass}>
            GitHub
          </a>
          <Link href="/check" className={cn(buttonVariants({ size: "sm", variant: "outline" }), "rounded-sm")}>
            Check a draft
          </Link>
        </nav>
      </div>
    </header>
  );
}

import type { Metadata } from "next";
import { Suspense } from "react";
import { CheckWorkspace } from "@/components/check-workspace";
import { readRealSamples } from "@/lib/real-samples";

export const metadata: Metadata = { title: "Check a draft | CiteSure" };

export default function CheckPage() {
  return (
    <Suspense
      fallback={
        <main id="main-content" className="mx-auto w-full max-w-5xl flex-1 px-4 py-10 sm:px-6">
          <p className="text-muted-foreground">Loading workspace…</p>
        </main>
      }
    >
      <CheckWorkspace samples={readRealSamples()} />
    </Suspense>
  );
}

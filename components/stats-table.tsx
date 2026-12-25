import type { ReactNode } from "react";
import type { StatsTable as Stats } from "@/scripts/lib/stats";

/** `label` names the scrolling region; `caption` is shown and holds the links to the files. */
export function StatsTable({ label, caption, table }: { label: string; caption: ReactNode; table: Stats }) {
  return (
    // Focusable, so a keyboard can scroll it on a narrow screen.
    <div className="overflow-x-auto rounded-lg border border-border bg-card" tabIndex={0} role="region" aria-label={label}>
      <table className="w-full text-left text-sm">
        <caption className="px-4 pt-3 pb-1 text-left text-sm text-muted-foreground">{caption}</caption>
        <thead>
          <tr className="border-b border-border">
            {table.head.map((head) => (
              <th key={head} scope="col" className="px-4 py-2 font-medium">
                {head}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {table.rows.map((row) => (
            <tr key={row.claim} className="border-b border-border last:border-0">
              <th scope="row" className="px-4 py-2 font-normal">
                {row.claim}
              </th>
              {row.values.map((value, index) => (
                <td key={table.head[index + 1]} className="px-4 py-2 whitespace-nowrap tabular-nums">
                  {value}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

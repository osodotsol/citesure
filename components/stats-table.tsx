import path from "node:path";
import type { StatsTable as Stats } from "@/scripts/lib/stats";

const REPO = "https://github.com/osodotsol/citesure/blob/main/";

export function StatsTable({ caption, table }: { caption: string; table: Stats }) {
  return (
    // Focusable, so a keyboard can scroll it on a narrow screen.
    <div className="overflow-x-auto rounded-xl border border-border bg-card" tabIndex={0} role="region" aria-label={caption}>
      <table className="w-full min-w-xl text-left text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="border-b border-border">
            {[...table.head, "File"].map((head) => (
              <th key={head} scope="col" className="px-4 py-2 font-medium">
                {head}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {table.rows.map((row) => (
            <tr key={`${row.file}-${row.claim}`} className="border-b border-border last:border-0">
              <th scope="row" className="px-4 py-2 font-normal">
                {row.claim}
              </th>
              {row.values.map((value, index) => (
                <td key={table.head[index + 1]} className="px-4 py-2 whitespace-nowrap tabular-nums">
                  {value}
                </td>
              ))}
              <td className="px-4 py-2 whitespace-nowrap text-muted-foreground">
                <a href={`${REPO}${row.file}`} target="_blank" rel="noreferrer" className="underline underline-offset-4">
                  {path.posix.basename(row.file)}
                </a>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

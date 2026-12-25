import type { JudgeTable } from "@/scripts/lib/evidence-numbers";

const NAMES: Record<string, string> = {
  supported: "Supported",
  partially_supported: "Partly",
  not_confirmed: "Not confirmed",
  contradicted: "Contradicted",
  couldnt_check: "No answer",
};

/** One split under one version of the labels. */
export function ConfusionTable({ run, table }: { run: string; table: JudgeTable }) {
  const title = `${run}: ${table.split === "dev" ? "dev" : "test"} cases, ${table.labels} labels`;
  const columns = Object.keys(Object.values(table.confusion)[0] ?? {});
  return (
    <div className="overflow-x-auto rounded-xl border border-border bg-card" tabIndex={0} role="region" aria-label={`Table: ${title}`}>
      <table className="w-full text-left text-xs">
        <caption className="px-3 pt-3 text-left text-sm font-medium">{title}</caption>
        <thead>
          <tr className="border-b border-border">
            <th scope="col" className="px-3 py-2 font-medium">Label</th>
            {columns.map((column) => (
              <th key={column} scope="col" className="px-2 py-2 font-medium">{NAMES[column] ?? column}</th>
            ))}
            <th scope="col" className="px-2 py-2 font-medium">Correct</th>
          </tr>
        </thead>
        <tbody>
          {Object.entries(table.confusion).map(([label, results]) => (
            <tr key={label} className="border-b border-border last:border-0">
              <th scope="row" className="px-3 py-2 font-normal">{NAMES[label] ?? label}</th>
              {columns.map((column) => (
                <td key={column} className="px-2 py-2 tabular-nums">{results[column]}</td>
              ))}
              <td className="px-2 py-2 font-medium whitespace-nowrap tabular-nums">{table.correctPerLabel[label]}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

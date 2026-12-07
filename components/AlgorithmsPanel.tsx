import type { SearchPayload } from "@/lib/dsa/types";

type Props = {
  payload: SearchPayload | null;
  roundTrip: number | null;
  /** The sidebar is dark; the mobile copy below the results is light. */
  variant?: "dark" | "light";
};

function milliseconds(value: number): string {
  return `${value.toFixed(2)} ms`;
}

export default function AlgorithmsPanel({ payload, roundTrip, variant = "dark" }: Props) {
  const indexed = payload?.indexed ?? null;
  const linear = payload?.linear ?? null;
  const ratio = payload?.ratio ?? { items: null, time: null };
  const dark = variant === "dark";

  const shell = dark
    ? "rounded-lg border border-white/15 bg-black/20 p-3 text-white/80 backdrop-blur-sm"
    : "rounded-lg border border-black/10 bg-[#fdfbf3]/95 p-3 text-slate-700 shadow-sm";
  const label = dark
    ? "text-[10px] font-semibold uppercase tracking-[0.14em] text-white/50"
    : "text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500";
  const rule = dark ? "border-white/15" : "border-slate-200";
  const muted = dark ? "text-white/55" : "text-slate-500";
  const faint = dark ? "text-white/40" : "text-slate-400";

  const equalClass =
    !payload || payload.equal === null
      ? `${dark ? "bg-white/10 text-white/70" : "bg-slate-100 text-slate-600"} mt-3 rounded-md px-2.5 py-1.5 text-xs`
      : payload.equal
        ? "mt-3 rounded-md bg-emerald-500/20 px-2.5 py-1.5 text-xs font-medium text-emerald-100"
        : "mt-3 rounded-md bg-red-500/25 px-2.5 py-1.5 text-xs font-semibold text-red-50";

  const equalText = !payload
    ? "waiting for a query"
    : payload.equal === null
      ? payload.note || "no query tokens — browse, not search results"
      : payload.equal
        ? `OK — same ${payload.count} result${payload.count === 1 ? "" : "s"}`
        : `MISMATCH — only indexed: ${
            payload.mismatch.only_indexed.join(", ") || "none"
          } · only linear: ${payload.mismatch.only_linear.join(", ") || "none"}`;

  const stats = payload?.index_stats;
  const tree = payload?.tree;
  const range =
    tree && (tree.from || tree.to)
      ? ` (range ${tree.from ?? "…"} → ${tree.to ?? "…"})`
      : " (no date range)";

  const diagnostics: [string, Record<string, number> | undefined][] = [
    ["indexed", indexed?.diagnostics],
    ["linear", linear?.diagnostics],
  ];

  return (
    <div className={shell}>
      <h2 className={`${label} mb-2`}>algorithms</h2>

      <table className="w-full text-xs">
        <thead>
          <tr className={`${label} text-left`}>
            <th className="font-normal">path</th>
            <th className="text-right font-normal">items</th>
            <th className="text-right font-normal">compute</th>
          </tr>
        </thead>
        <tbody className="font-mono tabular-nums">
          <tr>
            <td className="py-0.5">indexed</td>
            <td className="text-right">{indexed ? indexed.items_examined : "—"}</td>
            <td className="text-right">{indexed ? milliseconds(indexed.compute_ms) : "—"}</td>
          </tr>
          <tr>
            <td className="py-0.5">linear</td>
            <td className="text-right">{linear ? linear.items_examined : "—"}</td>
            <td className="text-right">{linear ? milliseconds(linear.compute_ms) : "—"}</td>
          </tr>
          <tr className={`border-t ${rule}`}>
            <td className="pt-1">ratio</td>
            <td className="pt-1 text-right">
              {ratio.items === null ? "—" : `${ratio.items.toFixed(1)}×`}
            </td>
            <td className="pt-1 text-right">
              {ratio.time === null ? "—" : `${ratio.time.toFixed(1)}×`}
            </td>
          </tr>
        </tbody>
      </table>

      <p className={equalClass}>{equalText}</p>

      <p className={`mt-2 font-mono text-[10px] leading-relaxed ${muted}`}>
        {stats
          ? `index: ${stats.terms} terms · ${stats.postings} postings · ${stats.trie_nodes} trie nodes · rebuild ${stats.build_ms.toFixed(0)} ms for ${stats.documents} rows`
          : ""}
      </p>

      <p className={`mt-1 font-mono text-[10px] leading-relaxed ${muted}`}>
        {tree
          ? `tree: height ${tree.height} · rotations ${tree.rotations} · nodes visited ${
              tree.nodes_visited ?? "—"
            }${range}`
          : ""}
      </p>

      <div className="mt-2 space-y-0.5">
        {diagnostics.map(([name, values]) =>
          values ? (
            <div
              key={name}
              className={`flex flex-wrap gap-x-2 gap-y-0.5 font-mono text-[10px] ${muted}`}
            >
              <span className={faint}>{name}</span>
              {Object.entries(values).map(([key, value]) => (
                <span key={key}>{`${key.replace(/_/g, " ")} ${value}`}</span>
              ))}
            </div>
          ) : null,
        )}
      </div>
      <p className={`mt-2 text-[9px] uppercase tracking-wider ${faint}`}>
        per-path diagnostics — not cross-comparable
      </p>

      <p className={`mt-3 border-t ${rule} pt-2 font-mono text-[10px] ${muted}`}>
        {roundTrip === null
          ? "round trip —"
          : `round trip ${roundTrip.toFixed(0)} ms (this browser, network included)`}
      </p>
    </div>
  );
}

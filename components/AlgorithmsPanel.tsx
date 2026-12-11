import type { SearchPayload } from "@/lib/dsa/types";

type Props = {
  payload: SearchPayload | null;
  roundTrip: number | null;
};

function milliseconds(value: number): string {
  return `${value.toFixed(2)} ms`;
}

export default function AlgorithmsPanel({ payload, roundTrip }: Props) {
  const indexed = payload?.indexed ?? null;
  const linear = payload?.linear ?? null;
  const ratio = payload?.ratio ?? { items: null, time: null };

  const equalClass =
    !payload || payload.equal === null
      ? "mt-3 rounded-md bg-cream px-2.5 py-1.5 text-xs text-ink/65"
      : payload.equal
        ? "mt-3 rounded-md bg-olive/10 px-2.5 py-1.5 text-xs font-medium text-olive"
        : "mt-3 rounded-md bg-brick/10 px-2.5 py-1.5 text-xs font-semibold text-red-deep";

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
    <div className="rounded-xl border border-olive/15 bg-paper p-3 shadow-sm">
      <h2 className="panel-label mb-2">algorithms</h2>

      <table className="w-full text-sm">
        <thead>
          <tr className="panel-label text-left">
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
          <tr className="border-t border-olive/15">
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

      <p className="mt-2 font-mono text-[11px] leading-relaxed text-ink/55">
        {stats
          ? `index: ${stats.terms} terms · ${stats.postings} postings · ${stats.trie_nodes} trie nodes · rebuild ${stats.build_ms.toFixed(0)} ms for ${stats.documents} rows`
          : ""}
      </p>

      <p className="mt-1 font-mono text-[11px] leading-relaxed text-ink/55">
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
              className="flex flex-wrap gap-x-2 gap-y-0.5 font-mono text-[11px] text-ink/55"
            >
              <span className="text-ink/40">{name}</span>
              {Object.entries(values).map(([key, value]) => (
                <span key={key}>{`${key.replace(/_/g, " ")} ${value}`}</span>
              ))}
            </div>
          ) : null,
        )}
      </div>
      <p className="mt-2 text-[10px] uppercase tracking-wider text-ink/40">
        per-path diagnostics — not cross-comparable
      </p>

      <p className="mt-3 border-t border-olive/15 pt-2 font-mono text-[11px] text-ink/55">
        {roundTrip === null
          ? "round trip —"
          : `round trip ${roundTrip.toFixed(0)} ms (this browser, network included)`}
      </p>
    </div>
  );
}

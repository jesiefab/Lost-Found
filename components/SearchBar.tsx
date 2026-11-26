type Props = {
  query: string;
  onQuery: (value: string) => void;
  category: string;
  onCategory: (value: string) => void;
  status: string;
  onStatus: (value: string) => void;
  from: string;
  onFrom: (value: string) => void;
  to: string;
  onTo: (value: string) => void;
  activeChip: string | null;
  onChip: (value: string) => void;
};

const CHIPS = [
  { value: "payong", label: "payong", warn: false },
  { value: "payo", label: "payo", warn: false },
  { value: "pa", label: "pa ⚠ worst case", warn: true },
  { value: "carved handle", label: "carved handle", warn: false },
  { value: "cellphone", label: "cellphone", warn: false },
];

const CATEGORIES = ["umbrella", "phone", "id", "bag", "paper", "other"];
const STATUSES = ["open", "claimed", "returned"];

export default function SearchBar({
  query,
  onQuery,
  category,
  onCategory,
  status,
  onStatus,
  from,
  onFrom,
  to,
  onTo,
  activeChip,
  onChip,
}: Props) {
  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <label className="sr-only" htmlFor="search">
          Search
        </label>
        <input
          id="search"
          type="search"
          autoComplete="off"
          placeholder="payong, carved handle, cellphone…"
          className="field w-full max-w-md"
          value={query}
          onChange={(event) => onQuery(event.target.value)}
        />

        <label className="sr-only" htmlFor="category">
          Category
        </label>
        <select
          id="category"
          className="field"
          value={category}
          onChange={(event) => onCategory(event.target.value)}
        >
          <option value="">any category</option>
          {CATEGORIES.map((value) => (
            <option key={value} value={value}>
              {value}
            </option>
          ))}
        </select>

        <label className="sr-only" htmlFor="status">
          Status
        </label>
        <select
          id="status"
          className="field"
          value={status}
          onChange={(event) => onStatus(event.target.value)}
        >
          <option value="">any status</option>
          {STATUSES.map((value) => (
            <option key={value} value={value}>
              {value}
            </option>
          ))}
        </select>

        <label className="sr-only" htmlFor="from">
          From date
        </label>
        <input
          id="from"
          type="date"
          className="field"
          value={from}
          onChange={(event) => onFrom(event.target.value)}
        />

        <label className="sr-only" htmlFor="to">
          To date
        </label>
        <input
          id="to"
          type="date"
          className="field"
          value={to}
          onChange={(event) => onTo(event.target.value)}
        />
      </div>

      <div className="mt-3 flex flex-wrap gap-2">
        {CHIPS.map((chip) => (
          <button
            key={chip.value}
            type="button"
            title={chip.warn ? "worst case: matches most of the vocabulary" : undefined}
            onClick={() => onChip(chip.value)}
            className={
              "chip" +
              (chip.warn ? " chip-warn" : "") +
              (activeChip === chip.value ? " chip-active" : "")
            }
          >
            {chip.label}
          </button>
        ))}
      </div>
    </>
  );
}

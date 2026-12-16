import LoadingSpinner from "@/components/LoadingSpinner";

export default function Loading() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center">
      <div className="flex flex-col items-center gap-3">
        <LoadingSpinner />
        <p className="font-fredoka text-sm text-ink/75">Loading…</p>
      </div>
    </div>
  );
}
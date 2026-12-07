export default function LoadingSpinner({ className = "h-24 w-24" }: { className?: string }) {
  return (
    <img
      src="/loading-mark.svg"
      alt=""
      aria-hidden
      className={`${className} animate-spin`}
    />
  );
}

/** Thin vertical rails framing the content column, a print-layout detail. */
export function FrameRails({ className = "" }: { className?: string }) {
  return (
    <div aria-hidden className={`pointer-events-none absolute inset-y-0 left-1/2 w-full max-w-6xl -translate-x-1/2 ${className}`}>
      <span className="absolute inset-y-0 left-6 w-px bg-line-soft" />
      <span className="absolute inset-y-0 right-6 w-px bg-line-soft" />
    </div>
  );
}

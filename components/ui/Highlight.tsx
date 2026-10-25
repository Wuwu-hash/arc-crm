import type { Range } from "@/components/dashboard/search";

/** `text` with the matched ranges wrapped in <mark> (styled per-surface by the caller's `className`). */
export function Highlight({ text, ranges, className }: { text: string; ranges?: Range[] | null; className?: string }) {
  if (!ranges?.length) return <>{text}</>;
  const sorted = [...ranges].sort((a, b) => a[0] - b[0]);
  const out: React.ReactNode[] = [];
  let at = 0;
  sorted.forEach(([s, e], i) => {
    if (e <= at) return;
    const start = Math.max(s, at);
    if (start > at) out.push(text.slice(at, start));
    out.push(
      <mark key={i} className={className}>
        {text.slice(start, e)}
      </mark>,
    );
    at = e;
  });
  if (at < text.length) out.push(text.slice(at));
  return <>{out}</>;
}

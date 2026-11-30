import type { ReactNode } from "react";

/**
 * Deliberately small markdown renderer: bold, inline code, bullets, numbered
 * lists and fenced code. No HTML injection, no external dependency.
 */

function inline(text: string, keyPrefix: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  const pattern = /(\*\*[^*]+\*\*|`[^`]+`)/g;
  let last = 0;
  let match: RegExpExecArray | null;
  let i = 0;
  while ((match = pattern.exec(text)) !== null) {
    if (match.index > last) nodes.push(text.slice(last, match.index));
    const token = match[0];
    if (token.startsWith("**")) {
      nodes.push(
        <strong key={`${keyPrefix}-b-${i}`} className="font-semibold text-mist-100">
          {token.slice(2, -2)}
        </strong>,
      );
    } else {
      nodes.push(
        <code
          key={`${keyPrefix}-c-${i}`}
          className="rounded border border-white/10 bg-white/[0.06] px-1 py-0.5 font-mono text-[12px] text-cyan-signal"
        >
          {token.slice(1, -1)}
        </code>,
      );
    }
    last = match.index + token.length;
    i += 1;
  }
  if (last < text.length) nodes.push(text.slice(last));
  return nodes;
}

export function RichText({ text }: { text: string }) {
  const blocks = text.split(/\n{2,}/);
  return (
    <div className="space-y-2.5 text-[14px] leading-relaxed text-mist-200">
      {blocks.map((block, bi) => {
        const trimmed = block.trim();
        if (!trimmed) return null;

        if (trimmed.startsWith("```")) {
          const body = trimmed.replace(/^```[a-z]*\n?/i, "").replace(/```$/, "");
          return (
            <pre
              key={bi}
              className="overflow-x-auto rounded-lg border border-white/10 bg-black/40 p-3 font-mono text-[12px] text-mist-200"
            >
              {body}
            </pre>
          );
        }

        const lines = trimmed.split("\n");
        const isBullets = lines.every((l) => /^\s*[-*•]\s+/.test(l));
        const isNumbered = lines.every((l) => /^\s*\d+[.)]\s+/.test(l));

        if (isBullets) {
          return (
            <ul key={bi} className="space-y-1.5 pl-1">
              {lines.map((l, li) => (
                <li key={li} className="flex gap-2">
                  <span className="mt-[7px] h-1 w-1 shrink-0 rounded-full bg-violet-glow" />
                  <span>{inline(l.replace(/^\s*[-*•]\s+/, ""), `${bi}-${li}`)}</span>
                </li>
              ))}
            </ul>
          );
        }

        if (isNumbered) {
          return (
            <ol key={bi} className="space-y-1.5 pl-1">
              {lines.map((l, li) => (
                <li key={li} className="flex gap-2">
                  <span className="font-mono text-[11px] text-mist-500">{li + 1}.</span>
                  <span>{inline(l.replace(/^\s*\d+[.)]\s+/, ""), `${bi}-${li}`)}</span>
                </li>
              ))}
            </ol>
          );
        }

        return (
          <p key={bi} className="whitespace-pre-wrap">
            {lines.map((l, li) => (
              <span key={li}>
                {inline(l, `${bi}-${li}`)}
                {li < lines.length - 1 ? "\n" : null}
              </span>
            ))}
          </p>
        );
      })}
    </div>
  );
}

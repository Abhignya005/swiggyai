"use client";

import React from "react";

/**
 * Safe minimal markdown renderer (bold, inline code, italic, bullets, blockquotes)
 * with zero dangerouslySetInnerHTML so untrusted text can never execute HTML/JS.
 */
function renderInline(line: string, keyPrefix: string): React.ReactNode[] {
  const tokens = line.split(/(\*\*[^*]+\*\*|`[^`]+`|_[^_]+_)/g);
  return tokens.map((tok, i) => {
    const key = `${keyPrefix}-${i}`;
    if (tok.startsWith("**") && tok.endsWith("**")) {
      return (
        <strong key={key} className="font-semibold text-stone-900 dark:text-[#FFF8F0]">
          {tok.slice(2, -2)}
        </strong>
      );
    }
    if (tok.startsWith("`") && tok.endsWith("`")) {
      return (
        <code
          key={key}
          className="rounded-md bg-stone-100/90 dark:bg-white/10 px-1.5 py-0.5 font-mono text-[11px] text-stone-800 dark:text-amber-200 border border-stone-200/80 dark:border-white/15"
        >
          {tok.slice(1, -1)}
        </code>
      );
    }
    if (tok.startsWith("_") && tok.endsWith("_") && tok.length > 2) {
      return (
        <em key={key} className="italic text-emerald-700 dark:text-emerald-400">
          {tok.slice(1, -1)}
        </em>
      );
    }
    return <React.Fragment key={key}>{tok}</React.Fragment>;
  });
}

export function MarkdownText({ content }: { content: string }) {
  const lines = content.split("\n");
  return (
    <div className="space-y-1.5 text-sm leading-relaxed text-stone-700 dark:text-stone-200">
      {lines.map((line, idx) => {
        const trimmed = line.trim();
        if (!trimmed) return <div key={idx} className="h-1" />;
        if (trimmed.startsWith("> ")) {
          return (
            <blockquote
              key={idx}
              className="border-l-2 border-red-400 bg-red-50/90 dark:bg-red-950/40 px-3 py-1.5 text-xs text-red-800 dark:text-red-200 rounded-r-lg"
            >
              {renderInline(trimmed.slice(2), `bq-${idx}`)}
            </blockquote>
          );
        }
        if (trimmed.startsWith("- ")) {
          return (
            <div key={idx} className="flex gap-2 pl-1">
              <span className="text-brand-500 mt-0.5">•</span>
              <span className="flex-1">{renderInline(trimmed.slice(2), `li-${idx}`)}</span>
            </div>
          );
        }
        return <p key={idx}>{renderInline(line, `p-${idx}`)}</p>;
      })}
    </div>
  );
}


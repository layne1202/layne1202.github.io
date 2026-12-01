import React from 'react';

interface MarkdownTextProps {
  text: string;
  className?: string;
  strongClassName?: string;
  emClassName?: string;
}

type TextSegment =
  | { type: 'text'; content: string }
  | { type: 'bold'; content: string }
  | { type: 'italic'; content: string }
  | { type: 'bold-italic'; content: string }
  | { type: 'underline'; content: string }
  | { type: 'code'; content: string }
  | { type: 'link'; label: string; href: string };

function isSafeHref(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  return (
    /^https?:\/\/[^\s]+$/i.test(trimmed) ||
    /^mailto:[^\s@]+@[^\s@]+\.[^\s@]+$/i.test(trimmed)
  );
}

/**
 * Strips inline formatting tokens (**bold**, *italic*, __underline__, `code`, markdown links)
 * and normalizes messy pasted whitespace (YCResume "清除样式" parity).
 */
export function stripInlineFormatting(input: string): string {
  return input
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1')
    .replace(/\*\*\*([^*]+?)\*\*\*/g, '$1')
    .replace(/\*\*([^*]+?)\*\*/g, '$1')
    .replace(/__([^_]+?)__/g, '$1')
    .replace(/\*([^*\s][^*]*?)\*/g, '$1')
    .replace(/`([^`]+?)`/g, '$1')
    .replace(/[\r\t]+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

/**
 * Safely parses inline ***bold italic***, **bold**, __underline__, *italic*, `code`,
 * and [label](https://...) syntax into React nodes without dangerouslySetInnerHTML.
 */
export function parseInlineMarkdown(input: string): TextSegment[] {
  const segments: TextSegment[] = [];
  const pattern =
    /(\*\*\*([^*]+?)\*\*\*|\*\*([^*]+?)\*\*|__([^_]+?)__|\*([^*\s][^*]*?)\*|`([^`]+?)`|\[([^\]]+)\]\(([^)]+)\))/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null = pattern.exec(input);

  while (match !== null) {
    if (match.index > lastIndex) {
      segments.push({
        type: 'text',
        content: input.slice(lastIndex, match.index),
      });
    }

    if (match[2] !== undefined) {
      segments.push({ type: 'bold-italic', content: match[2] });
    } else if (match[3] !== undefined) {
      segments.push({ type: 'bold', content: match[3] });
    } else if (match[4] !== undefined) {
      segments.push({ type: 'underline', content: match[4] });
    } else if (match[5] !== undefined) {
      segments.push({ type: 'italic', content: match[5] });
    } else if (match[6] !== undefined) {
      segments.push({ type: 'code', content: match[6] });
    } else if (match[7] !== undefined && match[8] !== undefined) {
      if (isSafeHref(match[8])) {
        segments.push({ type: 'link', label: match[7], href: match[8].trim() });
      } else {
        segments.push({ type: 'text', content: match[0] });
      }
    }

    lastIndex = pattern.lastIndex;
    match = pattern.exec(input);
  }

  if (lastIndex < input.length) {
    segments.push({
      type: 'text',
      content: input.slice(lastIndex),
    });
  }

  return segments;
}

export function MarkdownText({
  text,
  className,
  strongClassName,
  emClassName,
}: MarkdownTextProps): React.ReactElement {
  const segments = parseInlineMarkdown(text);
  return (
    <span className={className}>
      {segments.map((seg, idx) => {
        switch (seg.type) {
          case 'bold-italic':
            return (
              <strong
                key={idx}
                className={strongClassName ?? 'font-semibold italic text-slate-950'}
              >
                <em>{seg.content}</em>
              </strong>
            );
          case 'bold':
            return (
              <strong key={idx} className={strongClassName ?? 'font-semibold text-slate-950'}>
                {seg.content}
              </strong>
            );
          case 'underline':
            return (
              <span key={idx} className="underline decoration-slate-500 underline-offset-2">
                {seg.content}
              </span>
            );
          case 'italic':
            return (
              <em key={idx} className={emClassName ?? 'italic text-slate-800'}>
                {seg.content}
              </em>
            );
          case 'code':
            return (
              <code
                key={idx}
                className="rounded bg-slate-100 px-1 py-0.2 font-mono text-[0.88em] text-slate-800 [overflow-wrap:anywhere]"
              >
                {seg.content}
              </code>
            );
          case 'link':
            return (
              <a
                key={idx}
                href={seg.href}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => e.stopPropagation()}
                className="underline decoration-slate-400 underline-offset-2 hover:text-blue-700"
              >
                {seg.label}
              </a>
            );
          case 'text':
          default:
            return <React.Fragment key={idx}>{seg.content}</React.Fragment>;
        }
      })}
    </span>
  );
}

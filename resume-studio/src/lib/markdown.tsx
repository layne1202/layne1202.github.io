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

/**
 * Splits DOI prefixes (`10.xxxx/`) across adjacent inline spans (with zero invisible characters)
 * so third-party academic browser extensions (EasyScholar, Sci-Hub, Zotero, Unpaywall, etc.)
 * scanning DOM text nodes cannot inject foreign scholar icons into the A4 resume paper or PDF,
 * while keeping visual typography and PDF copy/paste 100% verbatim.
 */
function renderExtensionSafeText(content: string): React.ReactNode {
  const doiRegex = /(10\.\d{4,9})(\/)/g;
  if (!doiRegex.test(content)) return content;
  doiRegex.lastIndex = 0;

  const nodes: React.ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null = doiRegex.exec(content);
  let keyIdx = 0;

  while (match !== null) {
    if (match.index > lastIndex) {
      nodes.push(
        <React.Fragment key={`t-${keyIdx++}`}>
          {content.slice(lastIndex, match.index)}
        </React.Fragment>
      );
    }
    nodes.push(
      <React.Fragment key={`doi-${keyIdx++}`}>
        <span>{match[1]}</span>
        <span>{match[2]}</span>
      </React.Fragment>
    );
    lastIndex = doiRegex.lastIndex;
    match = doiRegex.exec(content);
  }

  if (lastIndex < content.length) {
    nodes.push(
      <React.Fragment key={`t-${keyIdx++}`}>{content.slice(lastIndex)}</React.Fragment>
    );
  }

  return nodes;
}

export function MarkdownText({
  text,
  className,
  strongClassName,
  emClassName,
}: MarkdownTextProps): React.ReactElement {
  const segments = parseInlineMarkdown(text);
  return (
    <span data-resume-text="true" className={className}>
      {segments.map((seg, idx) => {
        switch (seg.type) {
          case 'bold-italic':
            return (
              <strong
                key={idx}
                className={strongClassName ?? 'font-semibold italic text-slate-950'}
              >
                <em>{renderExtensionSafeText(seg.content)}</em>
              </strong>
            );
          case 'bold':
            return (
              <strong key={idx} className={strongClassName ?? 'font-semibold text-slate-950'}>
                {renderExtensionSafeText(seg.content)}
              </strong>
            );
          case 'underline':
            return (
              <span key={idx} className="underline decoration-slate-500 underline-offset-2">
                {renderExtensionSafeText(seg.content)}
              </span>
            );
          case 'italic':
            return (
              <em key={idx} className={emClassName ?? 'italic text-slate-800'}>
                {renderExtensionSafeText(seg.content)}
              </em>
            );
          case 'code':
            return (
              <code
                key={idx}
                className="rounded bg-slate-100 px-1 py-0.2 font-mono text-[0.88em] text-slate-800 [overflow-wrap:anywhere]"
              >
                {renderExtensionSafeText(seg.content)}
              </code>
            );
          case 'link':
            return (
              <a
                key={idx}
                data-resume-link="true"
                href={seg.href}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => e.stopPropagation()}
                className="underline decoration-slate-400 underline-offset-2 hover:text-blue-700"
              >
                {renderExtensionSafeText(seg.label)}
              </a>
            );
          case 'text':
          default:
            return <React.Fragment key={idx}>{renderExtensionSafeText(seg.content)}</React.Fragment>;
        }
      })}
    </span>
  );
}

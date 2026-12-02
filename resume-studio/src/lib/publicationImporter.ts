export type PublicationKind = 'article' | 'conference' | 'dataset' | 'preprint';

export type CitationStyle = 'compact' | 'apa' | 'ieee' | 'gbt7714';

export interface ParsedPublication {
  id: string;
  title: string;
  authors: string[];
  year: string;
  venue: string;
  volume?: string;
  issue?: string;
  pages?: string;
  doi?: string;
  type: PublicationKind;
  note?: string;
}

export const CITATION_STYLE_META: Record<
  CitationStyle,
  { label: string; shortDesc: string }
> = {
  compact: { label: '学术精简', shortDesc: '作者 (年份). 标题. *期刊*, 卷期页. DOI' },
  apa: { label: 'APA 7th', shortDesc: '国际期刊标准格式，适合英文 CV 与海外申请' },
  ieee: { label: 'IEEE', shortDesc: '工科/计算机常用引号标题与编号样式' },
  gbt7714: { label: 'GB/T 7714', shortDesc: '国内高校、基金与科研院所国标格式' },
};

export const SAMPLE_BIBTEX = `@article{smith2025ocean,
  title = {High-Resolution Global Ocean Carbon Flux Reconstruction Using Machine Learning},
  author = {Alex Chen and Ming Li and Sarah Johnson},
  journal = {Journal of Geophysical Research: Oceans},
  year = {2025},
  volume = {130},
  number = {4},
  pages = {e2024JC021456},
  doi = {10.1029/2024JC021456}
}

@inproceedings{chen2024climate,
  title = {Physics-Informed Neural Operators for Subsurface Marine Variability},
  author = {Chen, Alex and Zhang, Wei and Patel, Priya},
  booktitle = {Proceedings of the International Conference on Climate Informatics},
  year = {2024},
  pages = {112--121},
  doi = {10.1145/3650000.3650123}
}`;

function cleanLatexText(raw: string): string {
  return raw
    .replace(/\\&/g, '&')
    .replace(/\\%/g, '%')
    .replace(/\\_/g, '_')
    .replace(/\\textendash\b/g, '–')
    .replace(/--/g, '–')
    .replace(/\\['"`^~=.uvHcdb]\{?([a-zA-Z])\}?/g, '$1')
    .replace(/[{}]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function cleanDoi(raw: string): string {
  const trimmed = raw
    .trim()
    .replace(/^https?:\/\/(?:dx\.)?doi\.org\//i, '')
    .replace(/^doi:\s*/i, '');
  const match = trimmed.match(/10\.\d{4,9}\/[-._;()/:A-Za-z0-9]+/);
  if (!match) return '';
  return match[0].replace(/[.,;)\]]+$/, '');
}

export function extractDoisFromText(raw: string): string[] {
  const regex = /10\.\d{4,9}\/[-._;()/:A-Za-z0-9]+/g;
  const found = new Set<string>();
  let match: RegExpExecArray | null = regex.exec(raw);
  while (match !== null) {
    const cleaned = match[0].replace(/[.,;)\]]+$/, '');
    if (cleaned) found.add(cleaned);
    match = regex.exec(raw);
  }
  return Array.from(found);
}

export function normalizeOrcidId(raw: string): string {
  const match = raw.match(/(\d{4}-\d{4}-\d{4}-\d{3}[\dX])/i);
  return match ? match[1].toUpperCase() : '';
}

function normalizeAuthorName(raw: string): string {
  const cleaned = cleanLatexText(raw);
  if (!cleaned) return '';
  if (cleaned.includes(',')) {
    const parts = cleaned
      .split(',')
      .map((p) => p.trim())
      .filter(Boolean);
    if (parts.length >= 2) {
      return `${parts[1]} ${parts[0]}`.replace(/\s+/g, ' ').trim();
    }
  }
  return cleaned;
}

function splitBibAuthors(raw: string): string[] {
  const result: string[] = [];
  let depth = 0;
  let current = '';
  for (let i = 0; i < raw.length; i += 1) {
    const ch = raw[i];
    if (ch === '{') depth += 1;
    else if (ch === '}' && depth > 0) depth -= 1;

    if (depth === 0 && /^\s+and\s+/i.test(raw.slice(i))) {
      const m = raw.slice(i).match(/^\s+and\s+/i);
      if (m) {
        const normalized = normalizeAuthorName(current);
        if (normalized) result.push(normalized);
        current = '';
        i += m[0].length - 1;
        continue;
      }
    }
    current += ch;
  }
  const tail = normalizeAuthorName(current);
  if (tail) result.push(tail);
  return result;
}

function parseBibFields(body: string): Record<string, string> {
  const fields: Record<string, string> = {};
  let i = 0;
  const n = body.length;

  const skipWs = (): void => {
    while (i < n && /[\s,]/.test(body[i])) i += 1;
  };

  while (i < n) {
    skipWs();
    if (i >= n) break;

    const keyStart = i;
    while (i < n && /[a-zA-Z0-9_-]/.test(body[i])) i += 1;
    const key = body.slice(keyStart, i).trim().toLowerCase();
    if (!key) {
      i += 1;
      continue;
    }

    while (i < n && /\s/.test(body[i])) i += 1;
    if (body[i] !== '=') {
      while (i < n && body[i] !== ',') i += 1;
      continue;
    }
    i += 1; // skip '='
    while (i < n && /\s/.test(body[i])) i += 1;
    if (i >= n) break;

    let value = '';
    if (body[i] === '{') {
      let depth = 0;
      const start = i + 1;
      while (i < n) {
        if (body[i] === '{') depth += 1;
        else if (body[i] === '}') {
          depth -= 1;
          if (depth === 0) {
            value = body.slice(start, i);
            i += 1;
            break;
          }
        }
        i += 1;
      }
    } else if (body[i] === '"') {
      i += 1;
      const start = i;
      while (i < n) {
        if (body[i] === '"' && body[i - 1] !== '\\') {
          value = body.slice(start, i);
          i += 1;
          break;
        }
        i += 1;
      }
    } else {
      const start = i;
      while (i < n && body[i] !== ',' && body[i] !== '\n') i += 1;
      value = body.slice(start, i).trim();
    }

    fields[key] = value.trim();
  }

  return fields;
}

export function parseBibTeX(raw: string): ParsedPublication[] {
  const publications: ParsedPublication[] = [];
  let i = 0;
  const n = raw.length;
  let seq = 0;

  while (i < n) {
    const atIndex = raw.indexOf('@', i);
    if (atIndex < 0) break;
    i = atIndex + 1;

    const typeStart = i;
    while (i < n && /[a-zA-Z]/.test(raw[i])) i += 1;
    const entryType = raw.slice(typeStart, i).toLowerCase();

    while (i < n && /\s/.test(raw[i])) i += 1;
    const openChar = raw[i];
    if (openChar !== '{' && openChar !== '(') continue;
    const closeChar = openChar === '{' ? '}' : ')';

    let depth = 0;
    const blockStart = i + 1;
    let blockEnd = n;
    while (i < n) {
      if (raw[i] === openChar) depth += 1;
      else if (raw[i] === closeChar) {
        depth -= 1;
        if (depth === 0) {
          blockEnd = i;
          i += 1;
          break;
        }
      }
      i += 1;
    }

    if (entryType === 'comment' || entryType === 'preamble' || entryType === 'string') {
      continue;
    }

    const block = raw.slice(blockStart, blockEnd);
    const firstComma = block.indexOf(',');
    if (firstComma < 0) continue;

    const citationKey = block.slice(0, firstComma).trim();
    const fields = parseBibFields(block.slice(firstComma + 1));
    const title = cleanLatexText(fields.title ?? '');
    if (!title) continue;

    const kind: PublicationKind =
      entryType === 'inproceedings' || entryType === 'conference'
        ? 'conference'
        : entryType === 'dataset' || (fields.doi && fields.doi.toLowerCase().includes('zenodo'))
          ? 'dataset'
          : entryType === 'misc' && (fields.eprint || fields.archiveprefix)
            ? 'preprint'
            : 'article';

    seq += 1;
    publications.push({
      id: `bib_${seq}_${citationKey || seq}`,
      title,
      authors: fields.author ? splitBibAuthors(fields.author) : [],
      year: cleanLatexText(fields.year ?? ''),
      venue: cleanLatexText(
        fields.journal || fields.booktitle || fields.publisher || fields.howpublished || ''
      ),
      volume: cleanLatexText(fields.volume ?? '') || undefined,
      issue: cleanLatexText(fields.number ?? '') || undefined,
      pages: cleanLatexText(fields.pages ?? '') || undefined,
      doi: fields.doi ? cleanDoi(fields.doi) : undefined,
      type: kind,
      note: cleanLatexText(fields.note ?? '') || undefined,
    });
  }

  return publications;
}

interface CrossrefAuthor {
  given?: string;
  family?: string;
  name?: string;
}

interface CrossrefWorkMessage {
  title?: string[];
  author?: CrossrefAuthor[];
  'container-title'?: string[];
  issued?: { 'date-parts'?: number[][] };
  published?: { 'date-parts'?: number[][] };
  'published-print'?: { 'date-parts'?: number[][] };
  'published-online'?: { 'date-parts'?: number[][] };
  volume?: string;
  issue?: string;
  page?: string;
  DOI?: string;
  type?: string;
  publisher?: string;
}

function mapCrossrefType(rawType?: string): PublicationKind {
  const lower = (rawType ?? '').toLowerCase();
  if (lower.includes('proceedings') || lower.includes('conference')) return 'conference';
  if (lower.includes('dataset')) return 'dataset';
  if (lower.includes('posted-content') || lower.includes('preprint')) return 'preprint';
  return 'article';
}

async function fetchFromCrossref(doi: string): Promise<ParsedPublication | null> {
  const res = await fetch(`https://api.crossref.org/works/${encodeURIComponent(doi)}`, {
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) return null;
  const json = (await res.json()) as { message?: CrossrefWorkMessage };
  const msg = json.message;
  if (!msg) return null;

  const title = (msg.title?.[0] ?? '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
  if (!title) return null;

  const authors = (msg.author ?? [])
    .map((a) => {
      if (a.name) return a.name.trim();
      return [a.given, a.family].filter(Boolean).join(' ').trim();
    })
    .filter(Boolean);

  const dateParts =
    msg.issued?.['date-parts']?.[0] ??
    msg.published?.['date-parts']?.[0] ??
    msg['published-online']?.['date-parts']?.[0] ??
    msg['published-print']?.['date-parts']?.[0];
  const year = dateParts && dateParts[0] ? String(dateParts[0]) : '';

  return {
    id: `doi_${doi}`,
    title,
    authors,
    year,
    venue: msg['container-title']?.[0] || msg.publisher || '',
    volume: msg.volume || undefined,
    issue: msg.issue || undefined,
    pages: msg.page || undefined,
    doi: msg.DOI || doi,
    type: mapCrossrefType(msg.type),
  };
}

interface DataCiteAttributes {
  titles?: Array<{ title?: string }>;
  creators?: Array<{ name?: string; givenName?: string; familyName?: string }>;
  publicationYear?: number;
  publisher?: string;
  container?: { title?: string; volume?: string; issue?: string; firstPage?: string; lastPage?: string };
  types?: { resourceTypeGeneral?: string };
  doi?: string;
}

async function fetchFromDataCite(doi: string): Promise<ParsedPublication | null> {
  const res = await fetch(`https://api.datacite.org/dois/${encodeURIComponent(doi)}`, {
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) return null;
  const json = (await res.json()) as { data?: { attributes?: DataCiteAttributes } };
  const attrs = json.data?.attributes;
  if (!attrs) return null;

  const title = (attrs.titles?.[0]?.title ?? '').replace(/\s+/g, ' ').trim();
  if (!title) return null;

  const authors = (attrs.creators ?? [])
    .map((c) => {
      if (c.givenName || c.familyName) {
        return [c.givenName, c.familyName].filter(Boolean).join(' ').trim();
      }
      return c.name ? normalizeAuthorName(c.name) : '';
    })
    .filter(Boolean);

  const resourceType = (attrs.types?.resourceTypeGeneral ?? '').toLowerCase();
  const type: PublicationKind = resourceType.includes('dataset')
    ? 'dataset'
    : resourceType.includes('conference')
      ? 'conference'
      : resourceType.includes('preprint')
        ? 'preprint'
        : 'article';

  const pages =
    attrs.container?.firstPage && attrs.container?.lastPage
      ? `${attrs.container.firstPage}–${attrs.container.lastPage}`
      : attrs.container?.firstPage || undefined;

  return {
    id: `doi_${doi}`,
    title,
    authors,
    year: attrs.publicationYear ? String(attrs.publicationYear) : '',
    venue: attrs.container?.title || attrs.publisher || '',
    volume: attrs.container?.volume || undefined,
    issue: attrs.container?.issue || undefined,
    pages,
    doi: attrs.doi || doi,
    type,
  };
}

export async function fetchPublicationByDoi(rawDoi: string): Promise<ParsedPublication | null> {
  const doi = cleanDoi(rawDoi);
  if (!doi) return null;

  try {
    const crossref = await fetchFromCrossref(doi);
    if (crossref) return crossref;
  } catch {
    // fallback to DataCite
  }

  try {
    const datacite = await fetchFromDataCite(doi);
    if (datacite) return datacite;
  } catch {
    // ignore network failure
  }

  return null;
}

interface OrcidExternalId {
  'external-id-type'?: string;
  'external-id-value'?: string;
}

interface OrcidWorkSummary {
  title?: { title?: { value?: string } };
  'journal-title'?: { value?: string } | null;
  'publication-date'?: { year?: { value?: string } } | null;
  type?: string;
  'external-ids'?: { 'external-id'?: OrcidExternalId[] };
}

interface OrcidGroup {
  'work-summary'?: OrcidWorkSummary[];
}

export async function fetchPublicationsByOrcid(rawOrcid: string): Promise<ParsedPublication[]> {
  const orcid = normalizeOrcidId(rawOrcid);
  if (!orcid) return [];

  const res = await fetch(`https://pub.orcid.org/v3.0/${encodeURIComponent(orcid)}/works`, {
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) return [];

  const json = (await res.json()) as { group?: OrcidGroup[] };
  const groups = json.group ?? [];

  const basicList: ParsedPublication[] = [];
  for (let idx = 0; idx < groups.length; idx += 1) {
    const summary = groups[idx]?.['work-summary']?.[0];
    if (!summary) continue;
    const title = summary.title?.title?.value?.trim() ?? '';
    if (!title) continue;

    const extIds = summary['external-ids']?.['external-id'] ?? [];
    const doiEntry = extIds.find(
      (e) => (e['external-id-type'] ?? '').toLowerCase() === 'doi' && e['external-id-value']
    );
    const doi = doiEntry?.['external-id-value'] ? cleanDoi(doiEntry['external-id-value']) : undefined;
    const rawType = (summary.type ?? '').toLowerCase();
    const type: PublicationKind = rawType.includes('conference')
      ? 'conference'
      : rawType.includes('data')
        ? 'dataset'
        : rawType.includes('preprint')
          ? 'preprint'
          : 'article';

    basicList.push({
      id: `orcid_${idx}_${doi || idx}`,
      title,
      authors: [],
      year: summary['publication-date']?.year?.value ?? '',
      venue: summary['journal-title']?.value ?? '',
      doi,
      type,
    });
  }

  // Enrich up to 10 works that have DOIs to pull complete author lists & volume/pages
  const toEnrich = basicList.filter((p) => Boolean(p.doi)).slice(0, 10);
  const enrichedMap = new Map<string, ParsedPublication>();

  const chunkSize = 4;
  for (let offset = 0; offset < toEnrich.length; offset += chunkSize) {
    const slice = toEnrich.slice(offset, offset + chunkSize);
    const settled = await Promise.all(
      slice.map((item) => (item.doi ? fetchPublicationByDoi(item.doi) : Promise.resolve(null)))
    );
    settled.forEach((pub, i) => {
      const doiKey = slice[i]?.doi;
      if (pub && doiKey) {
        enrichedMap.set(doiKey, pub);
      }
    });
  }

  return basicList.map((item) => {
    if (item.doi && enrichedMap.has(item.doi)) {
      const rich = enrichedMap.get(item.doi)!;
      return {
        ...item,
        ...rich,
        id: item.id,
        venue: rich.venue || item.venue,
        year: rich.year || item.year,
      };
    }
    return item;
  });
}

function normalizeMatchToken(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9\u4e00-\u9fff]+/g, ' ').trim();
}

function isHighlightedAuthor(author: string, highlightNames: string[]): boolean {
  const authorNorm = normalizeMatchToken(author);
  if (!authorNorm) return false;
  const authorTokens = authorNorm.split(' ').filter(Boolean);

  for (const rawTarget of highlightNames) {
    const targetNorm = normalizeMatchToken(rawTarget);
    if (!targetNorm) continue;
    if (authorNorm === targetNorm || authorNorm.includes(targetNorm)) return true;

    const targetTokens = targetNorm.split(' ').filter(Boolean);
    if (targetTokens.length >= 2 && authorTokens.length >= 2) {
      // Match "Zhenguo Wang" vs "Wang Zhenguo" vs "Z. Wang" vs "Wang Z"
      const targetSet = new Set(targetTokens);
      if (authorTokens.every((t) => targetSet.has(t))) return true;

      const tFirst = targetTokens[0];
      const tLast = targetTokens[targetTokens.length - 1];
      const aFirst = authorTokens[0];
      const aLast = authorTokens[authorTokens.length - 1];

      const sameOrderInitial =
        aLast === tLast &&
        (aFirst === tFirst || aFirst[0] === tFirst[0]);
      const reversedInitial =
        aFirst === tLast &&
        (aLast === tFirst || aLast[0] === tFirst[0]);
      if (sameOrderInitial || reversedInitial) return true;
    }
  }

  return false;
}

function formatAuthorList(
  authors: string[],
  highlightNames: string[],
  maxVisible = 6
): string {
  if (authors.length === 0) return '';

  const formatted = authors.map((a) =>
    isHighlightedAuthor(a, highlightNames) ? `**${a}**` : a
  );

  if (formatted.length <= maxVisible) {
    return formatted.join(', ');
  }

  const head = formatted.slice(0, maxVisible);
  const highlightBeyond = formatted
    .slice(maxVisible)
    .find((entry) => entry.startsWith('**'));

  if (highlightBeyond) {
    return `${head.join(', ')}, ..., ${highlightBeyond}, et al.`;
  }
  return `${head.join(', ')}, et al.`;
}

function formatVolumeIssuePages(pub: ParsedPublication): string {
  const parts: string[] = [];
  if (pub.volume) {
    parts.push(pub.issue ? `${pub.volume}(${pub.issue})` : pub.volume);
  }
  if (pub.pages) {
    parts.push(pub.pages);
  }
  return parts.join(', ');
}

export function formatPublicationBullet(
  pub: ParsedPublication,
  style: CitationStyle,
  highlightAuthors: string[],
  index?: number
): string {
  const authorsStr = formatAuthorList(pub.authors, highlightAuthors);
  const year = pub.year.trim();
  const title = pub.title.trim().replace(/\.$/, '');
  const venue = pub.venue.trim();
  const volPages = formatVolumeIssuePages(pub);
  const doiPart = pub.doi ? `DOI: ${pub.doi}` : '';

  if (style === 'apa') {
    const pieces: string[] = [];
    if (authorsStr) pieces.push(`${authorsStr}${year ? ` (${year}).` : '.'}`);
    else if (year) pieces.push(`(${year}).`);
    pieces.push(`${title}.`);
    if (venue) {
      pieces.push(volPages ? `*${venue}*, ${volPages}.` : `*${venue}*.`);
    }
    if (doiPart) pieces.push(doiPart);
    return pieces.join(' ');
  }

  if (style === 'ieee') {
    const prefix = typeof index === 'number' ? `[${index + 1}] ` : '';
    const pieces: string[] = [];
    if (authorsStr) pieces.push(`${authorsStr},`);
    pieces.push(`"${title},"`);
    if (venue) pieces.push(`*${venue}*,`);
    if (pub.volume) pieces.push(`vol. ${pub.volume},`);
    if (pub.issue) pieces.push(`no. ${pub.issue},`);
    if (pub.pages) pieces.push(`pp. ${pub.pages},`);
    if (year) pieces.push(`${year}.`);
    if (doiPart) pieces.push(doiPart);
    return `${prefix}${pieces.join(' ').replace(/,\s*\./g, '.')}`;
  }

  if (style === 'gbt7714') {
    const typeTag =
      pub.type === 'conference'
        ? '[C]'
        : pub.type === 'dataset'
          ? '[DS]'
          : pub.type === 'preprint'
            ? '[EB/OL]'
            : '[J]';
    const prefix = typeof index === 'number' ? `[${index + 1}] ` : '';
    const pieces: string[] = [];
    if (authorsStr) pieces.push(`${authorsStr}.`);
    pieces.push(`${title}${typeTag}.`);
    if (venue) {
      const tail = [year, pub.volume ? (pub.issue ? `${pub.volume}(${pub.issue})` : pub.volume) : '']
        .filter(Boolean)
        .join(', ');
      const pageStr = pub.pages ? `: ${pub.pages}` : '';
      pieces.push(`*${venue}*${tail ? `, ${tail}` : ''}${pageStr}.`);
    } else if (year) {
      pieces.push(`${year}.`);
    }
    if (doiPart) pieces.push(doiPart);
    return `${prefix}${pieces.join(' ')}`;
  }

  // Default: 'compact' — super clean resume format
  const pieces: string[] = [];
  if (authorsStr) pieces.push(`${authorsStr}${year ? ` (${year})` : ''}.`);
  else if (year) pieces.push(`(${year}).`);
  pieces.push(`${title}.`);
  if (venue) {
    pieces.push(volPages ? `*${venue}*, ${volPages}.` : `*${venue}*.`);
  }
  if (doiPart) pieces.push(`(${pub.doi})`);
  return pieces.join(' ');
}

import type {
  BookProject,
  ChapterContent,
  ChapterMeta,
  ManuscriptStructure,
  Part,
} from '../types/models';

export type BookExportChapterFilter = 'all' | 'ready_only';
export type BookExportFormat = 'md' | 'txt' | 'html' | 'print_pdf';

export interface BookExportOptions {
  chapterFilter: BookExportChapterFilter;
  includeTitlePage: boolean;
  includeTableOfContents: boolean;
  includePartHeadings: boolean;
  chapterPageBreaks: boolean;
}

export const DEFAULT_BOOK_EXPORT_OPTIONS: BookExportOptions = {
  chapterFilter: 'all',
  includeTitlePage: true,
  includeTableOfContents: true,
  includePartHeadings: true,
  chapterPageBreaks: true,
};

export interface OrderedExportPart {
  part: Part;
  chapters: ChapterMeta[];
}

export interface BookExportPreviewStats {
  partsCount: number;
  chaptersCount: number;
  totalWords: number;
  orderedParts: OrderedExportPart[];
}

export function computeBookExportPreviewStats(
  structure: ManuscriptStructure,
  chaptersMeta: ChapterMeta[],
  chapterFilter: BookExportChapterFilter
): BookExportPreviewStats {
  const metaById = new Map(chaptersMeta.map((c) => [c.id, c]));
  const sortedParts = [...structure.parts].sort((a, b) => a.order - b.order);

  const orderedParts: OrderedExportPart[] = [];
  const includedChapterIds = new Set<string>();
  let chaptersCount = 0;
  let totalWords = 0;

  for (const part of sortedParts) {
    const partChapters: ChapterMeta[] = [];
    for (const chId of part.chapterIds) {
      const meta = metaById.get(chId);
      if (!meta) continue;
      if (chapterFilter === 'ready_only' && meta.status !== 'done') continue;
      partChapters.push(meta);
      includedChapterIds.add(meta.id);
      chaptersCount += 1;
      totalWords += meta.wordCount || 0;
    }
    if (partChapters.length > 0) {
      orderedParts.push({ part, chapters: partChapters });
    }
  }

  // Fallback for any orphaned chapters not listed in part.chapterIds
  const orphans = chaptersMeta
    .filter(
      (c) =>
        !includedChapterIds.has(c.id) &&
        (chapterFilter === 'all' || c.status === 'done')
    )
    .sort((a, b) => a.order - b.order);

  if (orphans.length > 0) {
    for (const ch of orphans) {
      chaptersCount += 1;
      totalWords += ch.wordCount || 0;
    }
    orderedParts.push({
      part: {
        id: 'orphan-part',
        title: 'Розділи поза частинами',
        order: sortedParts.length + 1,
        chapterIds: orphans.map((c) => c.id),
      },
      chapters: orphans,
    });
  }

  return {
    partsCount: orderedParts.length,
    chaptersCount,
    totalWords,
    orderedParts,
  };
}

/**
 * Safe filename slugifier preserving Ukrainian letters cleanly.
 */
export function buildBookExportFilename(
  bookTitle: string,
  ext: 'md' | 'txt' | 'html'
): string {
  const slug =
    bookTitle
      .trim()
      .toLowerCase()
      .replace(/[^\p{L}\p{N}_-]+/gu, '-')
      .replace(/-+/g, '-')
      .replace(/^-+|-+$/g, '') || 'knyha';
  return `${slug}.${ext}`;
}

export interface BuildBookDocumentInput {
  project: BookProject;
  structure: ManuscriptStructure;
  chaptersMeta: ChapterMeta[];
  chaptersContent: Record<string, ChapterContent>;
  options: BookExportOptions;
}

/**
 * Format 1 — Single Markdown (.md)
 * Pure manuscript prose only — strictly excludes ChapterNote and FragmentNote.
 */
export function buildBookMarkdown(input: BuildBookDocumentInput): string {
  const { project, structure, chaptersMeta, chaptersContent, options } = input;
  const stats = computeBookExportPreviewStats(
    structure,
    chaptersMeta,
    options.chapterFilter
  );

  const blocks: string[] = [];

  if (options.includeTitlePage) {
    const titleLines: string[] = [`# ${project.title.trim() || 'Без назви'}`];
    if (project.author.trim()) {
      titleLines.push(`**Автор:** ${project.author.trim()}`);
    }
    if (project.description.trim()) {
      titleLines.push('', project.description.trim());
    }
    blocks.push(titleLines.join('\n'));
  }

  if (options.includeTableOfContents && stats.chaptersCount > 0) {
    const tocLines: string[] = ['## Зміст', ''];
    let chNumber = 1;
    for (const group of stats.orderedParts) {
      if (options.includePartHeadings) {
        tocLines.push(`- **${group.part.title}**`);
        for (const ch of group.chapters) {
          tocLines.push(`  - ${chNumber}. ${ch.title}`);
          chNumber += 1;
        }
      } else {
        for (const ch of group.chapters) {
          tocLines.push(`- ${chNumber}. ${ch.title}`);
          chNumber += 1;
        }
      }
    }
    blocks.push(tocLines.join('\n'));
  }

  for (const group of stats.orderedParts) {
    if (options.includePartHeadings) {
      blocks.push(`# ${group.part.title}`);
    }
    for (const ch of group.chapters) {
      const rawContent = (chaptersContent[ch.id] ?? '').trim();
      const chapterBlock = rawContent
        ? `## ${ch.title}\n\n${rawContent}`
        : `## ${ch.title}`;
      blocks.push(chapterBlock);
    }
  }

  return blocks.join('\n\n---\n\n') + '\n';
}

function stripMarkdownHeadingPrefix(line: string): string {
  const trimmed = line.trim();
  // Preserve scene breaks (* * * or ---)
  if (/^(\*\s*\*\s*\*+|-{3,})$/.test(trimmed)) {
    return '                    * * *';
  }
  // Strip Markdown heading hashes (#, ##, ###, etc.) while keeping text
  const headingMatch = line.match(/^\s*#{1,6}\s+(.*)$/);
  if (headingMatch) {
    return headingMatch[1].trim();
  }
  return line;
}

function convertMarkdownChapterToPlainText(markdown: string): string {
  return markdown
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map(stripMarkdownHeadingPrefix)
    .join('\n')
    .trim();
}

/**
 * Format 2 — Plain Text (.txt)
 * Clean readable plain text with stripped Markdown heading prefixes and intact Ukrainian typography.
 */
export function buildBookPlainText(input: BuildBookDocumentInput): string {
  const { project, structure, chaptersMeta, chaptersContent, options } = input;
  const stats = computeBookExportPreviewStats(
    structure,
    chaptersMeta,
    options.chapterFilter
  );

  const sections: string[] = [];
  const majorRule = '================================================================';
  const minorRule = '----------------------------------------------------------------';

  if (options.includeTitlePage) {
    const headerLines: string[] = [
      majorRule,
      (project.title.trim() || 'БЕЗ НАЗВИ').toUpperCase(),
    ];
    if (project.author.trim()) {
      headerLines.push(`Автор: ${project.author.trim()}`);
    }
    headerLines.push(majorRule);
    if (project.description.trim()) {
      headerLines.push('', project.description.trim());
    }
    sections.push(headerLines.join('\n'));
  }

  if (options.includeTableOfContents && stats.chaptersCount > 0) {
    const tocLines: string[] = ['ЗМІСТ', minorRule];
    let chNum = 1;
    for (const group of stats.orderedParts) {
      if (options.includePartHeadings) {
        tocLines.push('', group.part.title.toUpperCase());
      }
      for (const ch of group.chapters) {
        tocLines.push(`  ${chNum}. ${ch.title}`);
        chNum += 1;
      }
    }
    sections.push(tocLines.join('\n'));
  }

  for (const group of stats.orderedParts) {
    if (options.includePartHeadings) {
      sections.push(`${majorRule}\n${group.part.title.toUpperCase()}\n${majorRule}`);
    }
    for (const ch of group.chapters) {
      const cleanBody = convertMarkdownChapterToPlainText(
        chaptersContent[ch.id] ?? ''
      );
      const chapterHeader = `${ch.title.toUpperCase()}\n${minorRule}`;
      sections.push(cleanBody ? `${chapterHeader}\n\n${cleanBody}` : chapterHeader);
    }
  }

  return sections.join('\n\n\n') + '\n';
}

export function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function renderInlineEscapedMarkdown(escapedLine: string): string {
  // Lightweight bold/italic rendering on already HTML-escaped text
  return escapedLine
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*(.+?)\*/g, '<em>$1</em>');
}

function renderChapterBodyToHtml(markdown: string): string {
  const normalized = markdown.replace(/\r\n/g, '\n').trim();
  if (!normalized) {
    return '<p class="empty-chapter"><em>(Розділ порожній)</em></p>';
  }

  const lines = normalized.split('\n');
  const htmlBlocks: string[] = [];
  let paragraphLines: string[] = [];

  const flushParagraph = () => {
    if (paragraphLines.length === 0) return;
    const joined = paragraphLines
      .map((l) => renderInlineEscapedMarkdown(escapeHtml(l)))
      .join('<br />');
    htmlBlocks.push(`<p>${joined}</p>`);
    paragraphLines = [];
  };

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      flushParagraph();
      continue;
    }

    // Scene break (* * * or ---)
    if (/^(\*\s*\*\s*\*+|-{3,})$/.test(trimmed)) {
      flushParagraph();
      htmlBlocks.push('<div class="scene-break" aria-label="Роздільник сцени">* * *</div>');
      continue;
    }

    // Subheadings (### or ## or #)
    const headingMatch = trimmed.match(/^(#{1,6})\s+(.*)$/);
    if (headingMatch) {
      flushParagraph();
      const headingText = renderInlineEscapedMarkdown(
        escapeHtml(headingMatch[2].trim())
      );
      htmlBlocks.push(`<h3>${headingText}</h3>`);
      continue;
    }

    paragraphLines.push(rawLine);
  }

  flushParagraph();
  return htmlBlocks.join('\n');
}

/**
 * Format 3 — Print-Ready HTML / PDF (.html)
 * Self-contained UTF-8 HTML document with book typography, proper HTML escaping,
 * clickable table of contents, and @media print pagination rules.
 */
export function buildBookPrintHtml(input: BuildBookDocumentInput): string {
  const { project, structure, chaptersMeta, chaptersContent, options } = input;
  const stats = computeBookExportPreviewStats(
    structure,
    chaptersMeta,
    options.chapterFilter
  );

  const safeTitle = escapeHtml(project.title.trim() || 'Без назви');
  const safeAuthor = escapeHtml(project.author.trim());
  const safeDescription = escapeHtml(project.description.trim()).replace(
    /\r?\n/g,
    '<br />'
  );

  const pageBreakClass = options.chapterPageBreaks ? ' page-break' : '';

  let titlePageHtml = '';
  if (options.includeTitlePage) {
    titlePageHtml = `
      <section class="title-page">
        <div class="title-page-inner">
          <div class="ornament">◆ ◆ ◆</div>
          <h1 class="book-title">${safeTitle}</h1>
          ${safeAuthor ? `<p class="book-author">${safeAuthor}</p>` : ''}
          ${
            safeDescription
              ? `<div class="book-description">${safeDescription}</div>`
              : ''
          }
        </div>
      </section>
    `;
  }

  let tocHtml = '';
  if (options.includeTableOfContents && stats.chaptersCount > 0) {
    const tocItems: string[] = [];
    let chNum = 1;
    for (let pIdx = 0; pIdx < stats.orderedParts.length; pIdx++) {
      const group = stats.orderedParts[pIdx];
      if (options.includePartHeadings) {
        tocItems.push(
          `<li class="toc-part"><a href="#part-${pIdx + 1}">${escapeHtml(
            group.part.title
          )}</a></li>`
        );
      }
      for (const ch of group.chapters) {
        tocItems.push(
          `<li class="toc-chapter"><a href="#chapter-${escapeHtml(
            ch.id
          )}"><span class="toc-num">${chNum}.</span> ${escapeHtml(
            ch.title
          )}</a></li>`
        );
        chNum += 1;
      }
    }

    tocHtml = `
      <nav class="toc-section${options.includeTitlePage ? ' page-break' : ''}" aria-label="Зміст книги">
        <h2 class="section-heading">Зміст</h2>
        <ul class="toc-list">
          ${tocItems.join('\n          ')}
        </ul>
      </nav>
    `;
  }

  const bodySections: string[] = [];
  let isFirstContentSection = !options.includeTitlePage && !tocHtml;

  for (let pIdx = 0; pIdx < stats.orderedParts.length; pIdx++) {
    const group = stats.orderedParts[pIdx];
    if (options.includePartHeadings) {
      const partBreak = isFirstContentSection ? '' : pageBreakClass;
      isFirstContentSection = false;
      bodySections.push(`
        <div id="part-${pIdx + 1}" class="part-heading-block${partBreak}">
          <div class="part-ornament">◆</div>
          <h2 class="part-title">${escapeHtml(group.part.title)}</h2>
        </div>
      `);
    }

    for (let cIdx = 0; cIdx < group.chapters.length; cIdx++) {
      const ch = group.chapters[cIdx];
      const shouldBreak =
        !isFirstContentSection &&
        options.chapterPageBreaks &&
        !(options.includePartHeadings && cIdx === 0);
      isFirstContentSection = false;

      const chapterHtmlBody = renderChapterBodyToHtml(
        chaptersContent[ch.id] ?? ''
      );
      bodySections.push(`
        <article id="chapter-${escapeHtml(ch.id)}" class="chapter-block${
        shouldBreak ? ' page-break' : ''
      }">
          <header class="chapter-header">
            <h2 class="chapter-title">${escapeHtml(ch.title)}</h2>
          </header>
          <div class="chapter-prose">
            ${chapterHtmlBody}
          </div>
        </article>
      `);
    }
  }

  return `<!DOCTYPE html>
<html lang="uk">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${safeTitle}</title>
  <style>
    @page {
      size: A4;
      margin: 22mm 20mm 24mm 20mm;
    }
    * {
      box-sizing: border-box;
    }
    html, body {
      margin: 0;
      padding: 0;
      background: #FAF6EE;
      color: #1F1A15;
      font-family: Georgia, "Times New Roman", serif;
      font-size: 12pt;
      line-height: 1.7;
      -webkit-font-smoothing: antialiased;
    }
    .book-container {
      max-width: 720px;
      margin: 0 auto;
      padding: 40px 28px 72px;
      background: #FAF6EE;
    }
    .title-page {
      min-height: 72vh;
      display: flex;
      align-items: center;
      justify-content: center;
      text-align: center;
      padding: 48px 16px;
      border-bottom: 1px solid #D8C7A8;
      margin-bottom: 36px;
    }
    .title-page-inner {
      max-width: 560px;
    }
    .ornament {
      color: #9E7C44;
      letter-spacing: 0.35em;
      font-size: 11pt;
      margin-bottom: 20px;
    }
    .book-title {
      font-size: 28pt;
      line-height: 1.2;
      margin: 0 0 16px;
      font-weight: 700;
      letter-spacing: 0.02em;
    }
    .book-author {
      font-size: 14pt;
      color: #5C4E3E;
      margin: 0 0 24px;
      font-style: italic;
    }
    .book-description {
      font-size: 11pt;
      color: #4A3E31;
      line-height: 1.6;
      margin-top: 24px;
      padding-top: 20px;
      border-top: 1px solid #D8C7A8;
    }
    .toc-section {
      padding: 24px 0 36px;
      border-bottom: 1px solid #D8C7A8;
      margin-bottom: 36px;
    }
    .section-heading {
      font-size: 18pt;
      text-align: center;
      margin: 0 0 20px;
      letter-spacing: 0.04em;
    }
    .toc-list {
      list-style: none;
      padding: 0;
      margin: 0;
    }
    .toc-part {
      font-weight: 700;
      font-size: 12.5pt;
      margin-top: 16px;
      margin-bottom: 6px;
      color: #3A2F25;
    }
    .toc-chapter {
      padding: 3px 0 3px 16px;
      font-size: 11.5pt;
    }
    .toc-list a {
      color: inherit;
      text-decoration: none;
    }
    .toc-list a:hover {
      text-decoration: underline;
    }
    .toc-num {
      color: #8C6F41;
      margin-right: 6px;
    }
    .part-heading-block {
      text-align: center;
      padding: 44px 12px 24px;
    }
    .part-ornament {
      color: #9E7C44;
      font-size: 12pt;
      margin-bottom: 8px;
    }
    .part-title {
      font-size: 21pt;
      margin: 0;
      letter-spacing: 0.04em;
      text-transform: uppercase;
    }
    .chapter-block {
      padding-top: 24px;
      margin-bottom: 42px;
    }
    .chapter-header {
      text-align: center;
      margin-bottom: 24px;
    }
    .chapter-title {
      font-size: 17pt;
      margin: 0;
      font-weight: 700;
      letter-spacing: 0.02em;
    }
    .chapter-prose p {
      margin: 0 0 1em;
      text-align: justify;
      text-indent: 1.5em;
    }
    .chapter-prose p:first-of-type,
    .chapter-prose h3 + p,
    .chapter-prose .scene-break + p {
      text-indent: 0;
    }
    .chapter-prose h3 {
      font-size: 13.5pt;
      margin: 1.8em 0 0.8em;
      text-align: center;
      font-weight: 600;
    }
    .scene-break {
      text-align: center;
      letter-spacing: 0.35em;
      color: #8C6F41;
      margin: 1.6em 0;
      font-weight: 600;
    }
    .empty-chapter {
      text-align: center;
      color: #7C6E5B;
      text-indent: 0 !important;
    }
    @media print {
      html, body, .book-container {
        background: #FFFFFF !important;
        color: #000000 !important;
        max-width: none;
        padding: 0;
        margin: 0;
      }
      .title-page, .toc-section {
        border-bottom-color: #CCCCCC;
      }
      .page-break {
        page-break-before: always;
        break-before: page;
      }
    }
  </style>
</head>
<body>
  <main class="book-container">
    ${titlePageHtml}
    ${tocHtml}
    ${bodySections.join('\n')}
  </main>
</body>
</html>
`;
}

export function triggerTextFileDownload(
  content: string,
  filename: string,
  mimeType: string
): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/**
 * Renders the self-contained print HTML inside a hidden iframe and triggers browser print/PDF dialog.
 */
export function printBookAsPdf(htmlDocument: string): {
  ok: boolean;
  error?: string;
} {
  try {
    const existingFrame = document.getElementById(
      'writing-studio-book-print-frame'
    );
    if (existingFrame && existingFrame.parentNode) {
      existingFrame.parentNode.removeChild(existingFrame);
    }

    const iframe = document.createElement('iframe');
    iframe.id = 'writing-studio-book-print-frame';
    iframe.title = 'Друк книги';
    iframe.setAttribute('aria-hidden', 'true');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    iframe.style.opacity = '0';
    iframe.style.pointerEvents = 'none';

    document.body.appendChild(iframe);

    const frameDoc = iframe.contentDocument || iframe.contentWindow?.document;
    const frameWin = iframe.contentWindow;
    if (!frameDoc || !frameWin) {
      if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
      return {
        ok: false,
        error:
          'Діалог друку заблоковано середовищем браузера. Скористайтеся кнопкою «Завантажити .html» та відкрийте файл для друку в PDF.',
      };
    }

    frameDoc.open();
    frameDoc.write(htmlDocument);
    frameDoc.close();

    window.setTimeout(() => {
      try {
        frameWin.focus();
        frameWin.print();
      } catch {
        // Handled if sandbox blocks print()
      }
      window.setTimeout(() => {
        if (iframe.parentNode) {
          iframe.parentNode.removeChild(iframe);
        }
      }, 60_000);
    }, 180);

    return { ok: true };
  } catch {
    return {
      ok: false,
      error:
        'Не вдалося відкрити вікно друку. Завантажте файл .html та збережіть його як PDF у браузері.',
    };
  }
}

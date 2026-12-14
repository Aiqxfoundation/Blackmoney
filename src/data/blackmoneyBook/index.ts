import { BLACKMONEY_GUIDE_CHAPTERS } from './chapters';
import { getDiagramSvgMarkup } from './diagrams';
import type { GuideBlock, GuideChapter } from './types';

export type { GuideBlock, GuideChapter, GuideDiagramId, GuideTone } from './types';
export { GuideDiagram } from './diagrams';
export { BLACKMONEY_GUIDE_CHAPTERS };

export const TOTAL_GUIDE_CHAPTERS = BLACKMONEY_GUIDE_CHAPTERS.length;

export function searchGuideChapters(query: string): GuideChapter[] {
  const q = query.trim().toLowerCase();
  if (!q) return BLACKMONEY_GUIDE_CHAPTERS;

  return BLACKMONEY_GUIDE_CHAPTERS.filter((ch) => {
    if (
      ch.number.toLowerCase().includes(q) ||
      ch.partLabel.toLowerCase().includes(q) ||
      ch.kicker.toLowerCase().includes(q) ||
      ch.title.toLowerCase().includes(q) ||
      ch.lead.toLowerCase().includes(q) ||
      ch.keyTakeaway.toLowerCase().includes(q)
    ) {
      return true;
    }

    for (const block of ch.blocks) {
      if (block.type === 'prose') {
        if (
          block.heading?.toLowerCase().includes(q) ||
          block.paragraphs.some((p) => p.toLowerCase().includes(q))
        ) {
          return true;
        }
      } else if (block.type === 'rules') {
        if (
          block.title.toLowerCase().includes(q) ||
          block.items.some(
            (i) => i.label.toLowerCase().includes(q) || i.detail.toLowerCase().includes(q)
          )
        ) {
          return true;
        }
      } else if (block.type === 'table') {
        if (
          block.title?.toLowerCase().includes(q) ||
          block.headers.some((h) => h.toLowerCase().includes(q)) ||
          block.rows.some((r) => r.some((cell) => cell.toLowerCase().includes(q)))
        ) {
          return true;
        }
      } else if (block.type === 'twoCol') {
        if (
          block.left.title.toLowerCase().includes(q) ||
          block.right.title.toLowerCase().includes(q) ||
          block.left.points.some((p) => p.toLowerCase().includes(q)) ||
          block.right.points.some((p) => p.toLowerCase().includes(q))
        ) {
          return true;
        }
      } else if (block.type === 'callout') {
        if (block.title.toLowerCase().includes(q) || block.body.toLowerCase().includes(q)) {
          return true;
        }
      } else if (block.type === 'checklist') {
        if (
          block.title.toLowerCase().includes(q) ||
          block.items.some((i) => i.toLowerCase().includes(q))
        ) {
          return true;
        }
      }
    }
    return false;
  });
}

function escHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatRichInlineHtml(input: string): string {
  return escHtml(input)
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/`([^`]+)`/g, '<code>$1</code>');
}

function renderBlockHtml(block: GuideBlock): string {
  switch (block.type) {
    case 'prose':
      return `<div class="block prose">${
        block.heading ? `<h3>${escHtml(block.heading)}</h3>` : ''
      }${block.paragraphs.map((p) => `<p>${formatRichInlineHtml(p)}</p>`).join('')}</div>`;
    case 'rules':
      return `<div class="block rules tone-${block.tone ?? 'neutral'}">
        <div class="block-title">${escHtml(block.title)}</div>
        <ul>${block.items
          .map(
            (item) =>
              `<li><strong>${escHtml(item.label)}:</strong> ${formatRichInlineHtml(item.detail)}</li>`
          )
          .join('')}</ul>
      </div>`;
    case 'table':
      return `<div class="block table-wrap">
        ${block.title ? `<div class="block-title">${escHtml(block.title)}</div>` : ''}
        <table>
          <thead><tr>${block.headers.map((h) => `<th>${escHtml(h)}</th>`).join('')}</tr></thead>
          <tbody>${block.rows
            .map(
              (row) =>
                `<tr>${row.map((cell) => `<td>${formatRichInlineHtml(cell)}</td>`).join('')}</tr>`
            )
            .join('')}</tbody>
        </table>
      </div>`;
    case 'twoCol':
      return `<div class="block two-col">
        <div class="col tone-${block.left.tone ?? 'gold'}">
          <div class="block-title">${escHtml(block.left.title)}</div>
          <ul>${block.left.points.map((pt) => `<li>${formatRichInlineHtml(pt)}</li>`).join('')}</ul>
        </div>
        <div class="col tone-${block.right.tone ?? 'green'}">
          <div class="block-title">${escHtml(block.right.title)}</div>
          <ul>${block.right.points.map((pt) => `<li>${formatRichInlineHtml(pt)}</li>`).join('')}</ul>
        </div>
      </div>`;
    case 'callout':
      return `<div class="block callout tone-${block.tone}">
        <div class="block-title">${escHtml(block.title)}</div>
        <p>${formatRichInlineHtml(block.body)}</p>
      </div>`;
    case 'checklist':
      return `<div class="block checklist">
        <div class="block-title">${escHtml(block.title)}</div>
        <ul>${block.items
          .map((item) => `<li><span class="chk">&#9744;</span> ${formatRichInlineHtml(item)}</li>`)
          .join('')}</ul>
      </div>`;
  }
}

export function buildFullGuideHtml(): string {
  const tocHtml = BLACKMONEY_GUIDE_CHAPTERS.map(
    (ch) => `
      <a class="toc-row" href="#chapter-${escHtml(ch.number)}">
        <span class="toc-num">CH ${escHtml(ch.number)}</span>
        <span class="toc-title">${escHtml(ch.title)}</span>
        <span class="toc-part">${escHtml(ch.partLabel)}</span>
      </a>`
  ).join('');

  const chaptersHtml = BLACKMONEY_GUIDE_CHAPTERS.map((ch) => {
    const diagramHtml = ch.diagramId
      ? `<figure class="diagram-box">
          ${getDiagramSvgMarkup(ch.diagramId)}
          ${ch.diagramCaption ? `<figcaption>${escHtml(ch.diagramCaption)}</figcaption>` : ''}
        </figure>`
      : '';

    return `<section class="guide-page" id="chapter-${escHtml(ch.number)}">
      <header class="page-head">
        <span>${escHtml(ch.partLabel)}</span>
        <span>Chapter ${escHtml(ch.number)} of ${TOTAL_GUIDE_CHAPTERS}</span>
      </header>
      <div class="kicker">${escHtml(ch.kicker)}</div>
      <h1>${escHtml(ch.title)}</h1>
      <p class="lead">${formatRichInlineHtml(ch.lead)}</p>
      ${diagramHtml}
      <div class="blocks">${ch.blocks.map(renderBlockHtml).join('')}</div>
      <footer class="page-foot">
        <span class="margin-rule"><strong>Key Takeaway:</strong> ${formatRichInlineHtml(ch.keyTakeaway)}</span>
        <span class="page-num">${escHtml(ch.number)} / ${TOTAL_GUIDE_CHAPTERS}</span>
      </footer>
    </section>`;
  }).join('\n');

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>BLACKMONEY — Platform &amp; Trading Guide</title>
<style>
  @page { size: A4; margin: 14mm; }
  * { box-sizing: border-box; }
  body {
    margin: 0; padding: 0;
    background: #0B0E11; color: #EAECEF;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Inter, Roboto, sans-serif;
    line-height: 1.55;
  }
  .toolbar {
    position: sticky; top: 0; z-index: 20;
    background: #14181F; border-bottom: 1px solid #2B3139;
    padding: 10px 20px; display: flex; justify-content: space-between; align-items: center;
  }
  .toolbar strong { color: #EAECEF; font-size: 14px; }
  .toolbar strong span { color: #F0B90B; }
  .print-btn {
    background: #F0B90B; color: #0B0E11; border: none; border-radius: 6px;
    padding: 8px 14px; font-weight: 700; font-size: 12px; cursor: pointer;
  }
  .wrap { max-width: 840px; margin: 0 auto; padding: 24px 16px 56px; }
  .cover, .toc-page, .guide-page {
    background: #14181F; border: 1px solid #2B3139; border-radius: 12px;
    padding: 32px 34px; margin-bottom: 24px;
    page-break-after: always; break-after: page;
  }
  .cover {
    background: linear-gradient(155deg, #181D25 0%, #0B0E11 100%);
    border-color: #F0B90B;
    min-height: 460px; display: flex; flex-direction: column; justify-content: space-between;
  }
  .cover .eyebrow { color: #F0B90B; font-family: monospace; font-size: 12px; letter-spacing: 0.1em; font-weight: 700; }
  .cover h1 { font-size: 36px; line-height: 1.15; margin: 12px 0; color: #EAECEF; }
  .cover h1 span { color: #F0B90B; }
  .cover .sub { font-size: 15px; color: #B7BDC6; max-width: 600px; }
  .cover-stats {
    display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px;
    border-top: 1px solid #2B3139; padding-top: 18px;
  }
  .cover-stats div { background: #181D25; border: 1px solid #2B3139; border-radius: 8px; padding: 12px; }
  .cover-stats strong { display: block; color: #F0B90B; font-size: 18px; font-family: monospace; }
  .cover-stats span { font-size: 11px; color: #848E9C; }
  .toc-page h2 { margin: 0 0 14px; font-size: 18px; color: #F0B90B; }
  .toc-grid { display: grid; grid-template-columns: 1fr; gap: 6px; }
  .toc-row {
    display: flex; align-items: center; justify-content: space-between; gap: 10px;
    padding: 8px 12px; border-radius: 6px; background: #181D25; border: 1px solid #2B3139;
    text-decoration: none; color: #EAECEF; font-size: 12.5px;
  }
  .toc-num { color: #F0B90B; font-family: monospace; font-weight: 700; min-width: 56px; }
  .toc-title { flex: 1; font-weight: 600; }
  .toc-part { color: #848E9C; font-size: 11px; }
  .page-head {
    display: flex; justify-content: space-between; gap: 12px;
    font-size: 11px; font-family: monospace; color: #848E9C;
    border-bottom: 1px solid #2B3139; padding-bottom: 8px; margin-bottom: 14px;
  }
  .kicker { color: #F0B90B; font-family: monospace; font-size: 11px; font-weight: 700; }
  .guide-page h1 { margin: 6px 0 8px; font-size: 22px; color: #EAECEF; line-height: 1.25; }
  .lead { margin: 0 0 16px; color: #B7BDC6; font-size: 13.5px; }
  .diagram-box {
    margin: 14px 0 16px; background: #10141B; border: 1px solid #2B3139; border-radius: 10px; padding: 12px;
  }
  .diagram-box figcaption { margin-top: 8px; font-size: 11px; color: #848E9C; }
  .block { margin-bottom: 14px; }
  .block h3 { margin: 0 0 6px; font-size: 14.5px; color: #EAECEF; }
  .block p { margin: 0 0 8px; font-size: 13px; color: #D1D5DB; }
  code { background: #1E2329; color: #FCD535; padding: 1px 5px; border-radius: 4px; font-size: 12px; }
  .block-title { font-size: 11.5px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.04em; margin-bottom: 8px; color: #F0B90B; font-family: monospace; }
  .rules, .callout, .checklist {
    background: #181D25; border: 1px solid #2B3139; border-radius: 8px; padding: 12px 14px;
  }
  .rules ul, .checklist ul, .two-col ul { margin: 0; padding-left: 18px; font-size: 12.5px; color: #D1D5DB; }
  .rules li, .checklist li, .two-col li { margin-bottom: 5px; }
  .checklist ul { list-style: none; padding-left: 2px; }
  .chk { color: #F0B90B; margin-right: 6px; font-weight: 700; }
  .two-col { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
  .col { background: #181D25; border: 1px solid #2B3139; border-radius: 8px; padding: 12px 14px; }
  .tone-green { border-color: rgba(14, 203, 129, 0.45); }
  .tone-green .block-title { color: #0ECB81; }
  .tone-red { border-color: rgba(246, 70, 93, 0.45); }
  .tone-red .block-title { color: #F6465D; }
  .tone-amber { border-color: rgba(247, 147, 26, 0.5); }
  .tone-amber .block-title { color: #F7931A; }
  table { width: 100%; border-collapse: collapse; font-size: 12px; background: #181D25; border: 1px solid #2B3139; }
  th, td { padding: 8px 10px; border-bottom: 1px solid #2B3139; text-align: left; vertical-align: top; }
  th { background: #1E2329; color: #F0B90B; font-size: 11px; text-transform: uppercase; }
  .page-foot {
    margin-top: 18px; padding-top: 10px; border-top: 1px solid #2B3139;
    display: flex; justify-content: space-between; align-items: baseline; gap: 12px;
    font-size: 11.5px; color: #848E9C;
  }
  .margin-rule strong { color: #F0B90B; }
  .page-num { font-family: monospace; color: #EAECEF; font-weight: 700; white-space: nowrap; }
  @media print {
    body { background: #FFFFFF; color: #111827; }
    .toolbar { display: none; }
    .wrap { max-width: none; padding: 0; }
    .guide-page, .toc-page {
      background: #FFFFFF; color: #111827; border: 1px solid #D1D5DB;
    }
    .cover { background: #14181F; color: #EAECEF; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    .guide-page h1, .block h3, .page-num { color: #0F172A; }
    .lead, .block p, .rules ul, .checklist ul, .two-col ul, td { color: #334155; }
    .rules, .callout, .checklist, .col, table, .toc-row { background: #F8FAFC; border-color: #CBD5E1; color: #0F172A; }
    th { background: #E2E8F0; color: #0F172A; }
    code { background: #E2E8F0; color: #92400E; }
    .diagram-box { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  }
</style>
</head>
<body>
  <div class="toolbar">
    <strong>BLACK<span>MONEY</span> · Platform &amp; Trading Guide</strong>
    <button class="print-btn" onclick="window.print()">Print / Save PDF</button>
  </div>
  <div class="wrap">
    <section class="cover">
      <div>
        <div class="eyebrow">BLACKMONEY TRADER MANUAL</div>
        <h1>BLACK<span>MONEY</span><br/>How to Use &amp; How to Trade</h1>
        <p class="sub">Focused reference covering the live platform layout, chart overlays, Main &amp; Forming channels, Volume Pools, trap sweeps, every trading decision, and position risk sizing.</p>
      </div>
      <div class="cover-stats">
        <div><strong>12</strong><span>Focused Chapters</span></div>
        <div><strong>6</strong><span>Visual Chart Guides</span></div>
        <div><strong>100%</strong><span>Applied UI &amp; Rules</span></div>
      </div>
    </section>

    <section class="toc-page">
      <h2>Guide Contents</h2>
      <div class="toc-grid">${tocHtml}</div>
    </section>

    ${chaptersHtml}
  </div>
</body>
</html>`;
}

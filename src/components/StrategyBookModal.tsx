import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Download,
  List,
  Printer,
  Search,
  X,
} from 'lucide-react';
import {
  BLACKMONEY_GUIDE_CHAPTERS,
  buildFullGuideHtml,
  GuideDiagram,
  searchGuideChapters,
  TOTAL_GUIDE_CHAPTERS,
  type GuideBlock,
  type GuideChapter,
  type GuideTone,
} from '../data/blackmoneyBook';

interface StrategyBookModalProps {
  open: boolean;
  onClose: () => void;
}

type ReaderMode = 'CHAPTER' | 'FULL_GUIDE';

function renderRichText(text: string): ReactNode[] {
  const tokens = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return tokens.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-[#EAECEF]">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code
          key={idx}
          className="px-1.5 py-0.5 mx-0.5 rounded bg-[#1E2329] border border-[#2B3139] text-[#FCD535] font-mono text-[11px]"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <Fragment key={idx}>{part}</Fragment>;
  });
}

function toneFrameClass(tone?: GuideTone): string {
  switch (tone) {
    case 'green':
      return 'border-[#0ECB81]/35 bg-[#0ECB81]/5';
    case 'red':
      return 'border-[#F6465D]/35 bg-[#F6465D]/5';
    case 'amber':
      return 'border-[#F7931A]/40 bg-[#F7931A]/5';
    case 'gold':
      return 'border-[#F0B90B]/40 bg-[#F0B90B]/5';
    default:
      return 'border-[#2B3139] bg-[#181D25]';
  }
}

function toneHeadingClass(tone?: GuideTone): string {
  switch (tone) {
    case 'green':
      return 'text-[#0ECB81]';
    case 'red':
      return 'text-[#F6465D]';
    case 'amber':
      return 'text-[#F7931A]';
    case 'gold':
      return 'text-[#F0B90B]';
    default:
      return 'text-[#EAECEF]';
  }
}

function renderGuideBlock(block: GuideBlock, idx: number) {
  if (block.type === 'prose') {
    return (
      <div key={idx} className="space-y-2">
        {block.heading && (
          <h3 className="font-display font-semibold text-sm text-[#EAECEF] tracking-tight">
            {block.heading}
          </h3>
        )}
        {block.paragraphs.map((p, pIdx) => (
          <p key={pIdx} className="text-[13px] leading-relaxed text-[#B7BDC6]">
            {renderRichText(p)}
          </p>
        ))}
      </div>
    );
  }

  if (block.type === 'rules') {
    return (
      <div
        key={idx}
        className={`rounded-lg border p-3.5 space-y-2 ${toneFrameClass(block.tone)}`}
      >
        <div
          className={`text-[11px] font-mono font-bold uppercase tracking-wider ${toneHeadingClass(
            block.tone
          )}`}
        >
          {block.title}
        </div>
        <ul className="space-y-1.5 text-xs text-[#B7BDC6]">
          {block.items.map((item, iIdx) => (
            <li key={iIdx} className="leading-relaxed">
              <strong className="text-[#EAECEF] font-semibold">{item.label}:</strong>{' '}
              {renderRichText(item.detail)}
            </li>
          ))}
        </ul>
      </div>
    );
  }

  if (block.type === 'table') {
    return (
      <div key={idx} className="space-y-1.5">
        {block.title && (
          <div className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#F0B90B]">
            {block.title}
          </div>
        )}
        <div className="overflow-x-auto rounded-lg border border-[#2B3139] bg-[#181D25]">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="bg-[#1E2329] border-b border-[#2B3139] text-[#F0B90B] font-mono text-[10.5px] uppercase">
                {block.headers.map((h, hIdx) => (
                  <th key={hIdx} className="px-3 py-2 text-left font-semibold">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#2B3139]">
              {block.rows.map((row, rIdx) => (
                <tr key={rIdx} className="hover:bg-[#1E2329]/60">
                  {row.map((cell, cIdx) => (
                    <td
                      key={cIdx}
                      className={`px-3 py-2 align-top leading-relaxed ${
                        cIdx === 0 ? 'font-medium text-[#EAECEF]' : 'text-[#B7BDC6]'
                      }`}
                    >
                      {renderRichText(cell)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  if (block.type === 'twoCol') {
    return (
      <div key={idx} className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div
          className={`rounded-lg border p-3.5 space-y-2 ${toneFrameClass(
            block.left.tone ?? 'gold'
          )}`}
        >
          <div
            className={`text-[11px] font-mono font-bold uppercase tracking-wider ${toneHeadingClass(
              block.left.tone ?? 'gold'
            )}`}
          >
            {block.left.title}
          </div>
          <ul className="list-disc pl-4 space-y-1.5 text-xs text-[#B7BDC6]">
            {block.left.points.map((pt, pIdx) => (
              <li key={pIdx} className="leading-relaxed">
                {renderRichText(pt)}
              </li>
            ))}
          </ul>
        </div>
        <div
          className={`rounded-lg border p-3.5 space-y-2 ${toneFrameClass(
            block.right.tone ?? 'green'
          )}`}
        >
          <div
            className={`text-[11px] font-mono font-bold uppercase tracking-wider ${toneHeadingClass(
              block.right.tone ?? 'green'
            )}`}
          >
            {block.right.title}
          </div>
          <ul className="list-disc pl-4 space-y-1.5 text-xs text-[#B7BDC6]">
            {block.right.points.map((pt, pIdx) => (
              <li key={pIdx} className="leading-relaxed">
                {renderRichText(pt)}
              </li>
            ))}
          </ul>
        </div>
      </div>
    );
  }

  if (block.type === 'callout') {
    return (
      <div
        key={idx}
        className={`rounded-lg border p-3.5 space-y-1.5 ${toneFrameClass(block.tone)}`}
      >
        <div
          className={`text-[11px] font-mono font-bold uppercase tracking-wider ${toneHeadingClass(
            block.tone
          )}`}
        >
          {block.title}
        </div>
        <p className="text-xs text-[#EAECEF] leading-relaxed">{renderRichText(block.body)}</p>
      </div>
    );
  }

  return (
    <div key={idx} className="rounded-lg border border-[#2B3139] bg-[#181D25] p-3.5 space-y-2">
      <div className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#0ECB81]">
        {block.title}
      </div>
      <ul className="space-y-1.5 text-xs text-[#B7BDC6]">
        {block.items.map((item, iIdx) => (
          <li key={iIdx} className="flex items-start gap-2 leading-relaxed">
            <span className="font-mono text-[#F0B90B] shrink-0" aria-hidden="true">
              [ ]
            </span>
            <span>{renderRichText(item)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function GuideChapterSheet({ chapter }: { chapter: GuideChapter }) {
  return (
    <article className="rounded-xl border border-[#2B3139] bg-[#14181F] p-5 sm:p-7 space-y-4 shadow-lg">
      <header className="pb-2.5 border-b border-[#2B3139] flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-[#848E9C]">
        <span>{chapter.partLabel}</span>
        <span className="text-[#B7BDC6]">
          Chapter {chapter.number} of {TOTAL_GUIDE_CHAPTERS}
        </span>
      </header>

      <div className="space-y-1.5">
        <div className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#F0B90B]">
          {chapter.kicker}
        </div>
        <h2 className="font-display font-bold text-xl sm:text-2xl text-[#EAECEF] tracking-tight leading-snug">
          {chapter.title}
        </h2>
        <p className="text-[13.5px] text-[#B7BDC6] leading-relaxed">
          {renderRichText(chapter.lead)}
        </p>
      </div>

      {chapter.diagramId && (
        <GuideDiagram id={chapter.diagramId} caption={chapter.diagramCaption} />
      )}

      <div className="space-y-3.5">
        {chapter.blocks.map((block, idx) => renderGuideBlock(block, idx))}
      </div>

      <footer className="pt-3 border-t border-[#2B3139] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11.5px]">
        <div className="text-[#848E9C] leading-relaxed">
          <strong className="font-mono text-[#F0B90B] uppercase mr-1.5">Key Takeaway:</strong>
          {renderRichText(chapter.keyTakeaway)}
        </div>
        <div className="font-mono tabular-nums font-bold text-[#EAECEF] shrink-0">
          {chapter.number} / {TOTAL_GUIDE_CHAPTERS}
        </div>
      </footer>
    </article>
  );
}

export function StrategyBookModal({ open, onClose }: StrategyBookModalProps) {
  const [chapterIndex, setChapterIndex] = useState<number>(0);
  const [readerMode, setReaderMode] = useState<ReaderMode>('CHAPTER');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [tocOpenMobile, setTocOpenMobile] = useState<boolean>(false);
  const scrollContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (
        e.key === 'ArrowRight' &&
        document.activeElement?.tagName !== 'INPUT'
      ) {
        setChapterIndex((i) => Math.min(TOTAL_GUIDE_CHAPTERS - 1, i + 1));
      } else if (
        e.key === 'ArrowLeft' &&
        document.activeElement?.tagName !== 'INPUT'
      ) {
        setChapterIndex((i) => Math.max(0, i - 1));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, [chapterIndex, readerMode]);

  const activeChapter =
    BLACKMONEY_GUIDE_CHAPTERS[
      Math.max(0, Math.min(TOTAL_GUIDE_CHAPTERS - 1, chapterIndex))
    ];

  const filteredChapters = useMemo(
    () => searchGuideChapters(searchQuery),
    [searchQuery]
  );

  if (!open) return null;

  const goToChapter = (idx: number) => {
    setChapterIndex(Math.max(0, Math.min(TOTAL_GUIDE_CHAPTERS - 1, idx)));
    setReaderMode('CHAPTER');
    setTocOpenMobile(false);
  };

  const handleDownloadGuide = () => {
    const html = buildFullGuideHtml();
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'BLACKMONEY-Platform-Trading-Guide.html';
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const handlePrintPdf = () => {
    window.print();
  };

  return (
    <div
      className="strategy-book-overlay fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="BLACKMONEY Platform & Trading Guide"
    >
      <div className="strategy-book-shell slab-surface rounded-xl w-full max-w-5xl h-[90vh] flex flex-col overflow-hidden">
        {/* Top Toolbar */}
        <header className="strategy-book-chrome px-3 sm:px-5 py-3 border-b border-[#2B3139] bg-[#181D25] flex flex-wrap items-center justify-between gap-2.5 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setTocOpenMobile((v) => !v)}
              className="lg:hidden tactile-key h-8 w-8 rounded-lg inline-flex items-center justify-center text-[#EAECEF] cursor-pointer"
              title="Toggle Chapters"
              aria-label="Toggle Chapters"
            >
              <List className="w-4 h-4 text-[#F0B90B]" />
            </button>
            <BookOpen className="w-4 h-4 text-[#F0B90B] shrink-0" />
            <div className="min-w-0">
              <div className="font-display font-bold text-sm text-[#EAECEF] truncate">
                BLACK<span className="text-[#F0B90B]">MONEY</span> · Platform &amp; Trading Guide
              </div>
              <div className="text-[11px] font-mono text-[#848E9C] truncate">
                How to Use the Platform · How to Read Signals · How to Trade Decisions
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <div className="hidden sm:flex items-center recessed-well p-0.5 rounded-lg">
              <button
                type="button"
                onClick={() => setReaderMode('CHAPTER')}
                className={`h-7 px-2.5 rounded-md font-medium cursor-pointer transition-all whitespace-nowrap ${
                  readerMode === 'CHAPTER'
                    ? 'tactile-key text-[#F0B90B] font-semibold'
                    : 'text-[#848E9C] hover:text-[#EAECEF]'
                }`}
              >
                By Chapter
              </button>
              <button
                type="button"
                onClick={() => setReaderMode('FULL_GUIDE')}
                className={`h-7 px-2.5 rounded-md font-medium cursor-pointer transition-all whitespace-nowrap ${
                  readerMode === 'FULL_GUIDE'
                    ? 'tactile-key text-[#F0B90B] font-semibold'
                    : 'text-[#848E9C] hover:text-[#EAECEF]'
                }`}
              >
                Full Guide
              </button>
            </div>

            <button
              type="button"
              onClick={handleDownloadGuide}
              className="tactile-cta h-8 px-3 rounded-lg font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              title="Download complete BLACKMONEY guide (open in any browser to read offline or Save as PDF)"
            >
              <Download className="w-3.5 h-3.5 shrink-0" />
              <span>Download Guide</span>
            </button>

            <button
              type="button"
              onClick={handlePrintPdf}
              className="tactile-key h-8 px-2.5 rounded-lg text-[#EAECEF] hover:text-[#FCD535] font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              title="Print current view or save as PDF"
            >
              <Printer className="w-3.5 h-3.5 text-[#F0B90B] shrink-0" />
              <span className="hidden md:inline">Print / PDF</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="tactile-key h-8 w-8 rounded-lg text-[#848E9C] hover:text-[#EAECEF] inline-flex items-center justify-center cursor-pointer"
              aria-label="Close Guide"
              title="Close (Esc)"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Body */}
        <div className="strategy-book-body flex-1 flex min-h-0 overflow-hidden relative">
          {/* Chapter Sidebar */}
          <aside
            className={`strategy-book-sidebar ${
              tocOpenMobile
                ? 'absolute inset-y-0 left-0 z-30 flex w-72 shadow-2xl'
                : 'hidden lg:flex w-72 shrink-0'
            } flex-col border-r border-[#2B3139] bg-[#10141B] overflow-hidden`}
          >
            <div className="p-3 border-b border-[#2B3139] space-y-2 shrink-0">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[#848E9C] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search Pool, Risky Short, Stop..."
                  className="desk-input w-full pl-8 pr-7 py-1.5 rounded-lg text-xs placeholder-[#5E6673]"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-[#848E9C] hover:text-[#EAECEF] cursor-pointer"
                    aria-label="Clear search"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              <div className="text-[10.5px] font-mono text-[#848E9C]">
                {filteredChapters.length} of {TOTAL_GUIDE_CHAPTERS} Chapters
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-2 space-y-1">
              {filteredChapters.length === 0 ? (
                <div className="p-3 text-xs text-[#848E9C] text-center">
                  No chapters matched &ldquo;{searchQuery}&rdquo;.
                </div>
              ) : (
                filteredChapters.map((ch) => {
                  const idx = BLACKMONEY_GUIDE_CHAPTERS.findIndex(
                    (c) => c.number === ch.number
                  );
                  const isActive = readerMode === 'CHAPTER' && idx === chapterIndex;
                  return (
                    <button
                      key={ch.number}
                      type="button"
                      onClick={() => goToChapter(idx)}
                      className={`w-full text-left px-2.5 py-2 rounded-lg text-xs transition-all cursor-pointer border ${
                        isActive
                          ? 'bg-[#1E2329] border-[#F0B90B]/45 text-[#EAECEF]'
                          : 'border-transparent hover:bg-[#181D25] text-[#B7BDC6]'
                      }`}
                    >
                      <div className="flex items-center justify-between text-[10px] font-mono">
                        <span className={isActive ? 'text-[#F0B90B] font-bold' : 'text-[#848E9C]'}>
                          CH {ch.number}
                        </span>
                        <span className="text-[#848E9C]">{ch.partLabel}</span>
                      </div>
                      <div className="font-semibold text-[11.5px] mt-0.5 leading-snug">
                        {ch.title}
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </aside>

          {/* Main Reading Pane */}
          <div
            ref={scrollContainerRef}
            className="strategy-book-scroll flex-1 overflow-y-auto bg-[#0B0E11] p-3 sm:p-6"
          >
            <div className="max-w-3xl mx-auto space-y-5">
              {readerMode === 'CHAPTER' ? (
                <GuideChapterSheet chapter={activeChapter} />
              ) : (
                BLACKMONEY_GUIDE_CHAPTERS.map((ch) => (
                  <GuideChapterSheet key={ch.number} chapter={ch} />
                ))
              )}
            </div>
          </div>
        </div>

        {/* Bottom Navigation */}
        <footer className="strategy-book-chrome px-3 sm:px-5 py-2.5 border-t border-[#2B3139] bg-[#181D25] flex items-center justify-between gap-2.5 shrink-0 text-xs">
          <button
            type="button"
            disabled={readerMode === 'FULL_GUIDE' || chapterIndex <= 0}
            onClick={() => goToChapter(chapterIndex - 1)}
            className="tactile-key h-8 px-3 rounded-lg text-[#EAECEF] font-medium inline-flex items-center gap-1 cursor-pointer disabled:opacity-40 whitespace-nowrap"
          >
            <ChevronLeft className="w-3.5 h-3.5 text-[#F0B90B]" />
            <span>Prev Chapter</span>
          </button>

          <div className="font-mono text-[11px] text-[#848E9C] truncate">
            {readerMode === 'FULL_GUIDE'
              ? `Viewing All ${TOTAL_GUIDE_CHAPTERS} Chapters`
              : `Chapter ${activeChapter.number} of ${TOTAL_GUIDE_CHAPTERS} · ${activeChapter.title}`}
          </div>

          <button
            type="button"
            disabled={readerMode === 'FULL_GUIDE' || chapterIndex >= TOTAL_GUIDE_CHAPTERS - 1}
            onClick={() => goToChapter(chapterIndex + 1)}
            className="tactile-key h-8 px-3 rounded-lg text-[#EAECEF] font-medium inline-flex items-center gap-1 cursor-pointer disabled:opacity-40 whitespace-nowrap"
          >
            <span>Next Chapter</span>
            <ChevronRight className="w-3.5 h-3.5 text-[#F0B90B]" />
          </button>
        </footer>
      </div>
    </div>
  );
}

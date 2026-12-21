import { useEffect, useMemo, useRef, useState, Fragment, type ReactNode } from 'react';
import {
  ArrowLeft,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Menu,
  Search,
  X,
} from 'lucide-react';
import {
  BLACKMONEY_GUIDE_CHAPTERS,
  GUIDE_GROUPS,
  GuideDiagram,
  TOTAL_GUIDE_CHAPTERS,
  getBlockHeading,
  searchGuideChapters,
  type GuideBlock,
  type GuideChapter,
  type GuideTone,
} from '../data/blackmoneyBook';

interface GuidePageProps {
  onClose: () => void;
}

type ReaderMode = 'DOC' | 'ALL';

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
          className="px-1.5 py-0.5 mx-0.5 rounded bg-[#181D26] text-[#EAECEF] font-mono text-[12px] tabular-nums"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <Fragment key={idx}>{part}</Fragment>;
  });
}

function toneHeadingClass(tone?: GuideTone): string {
  switch (tone) {
    case 'green':
      return 'text-[#0ECB81]';
    case 'blue':
      return 'text-[#38BDF8]';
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

function toneSurfaceClass(tone?: GuideTone): string {
  switch (tone) {
    case 'green':
      return 'border-[#0ECB81]/25 bg-[#0ECB81]/[0.04]';
    case 'blue':
      return 'border-[#38BDF8]/25 bg-[#38BDF8]/[0.04]';
    case 'red':
      return 'border-[#F6465D]/25 bg-[#F6465D]/[0.04]';
    case 'amber':
      return 'border-[#F7931A]/25 bg-[#F7931A]/[0.04]';
    case 'gold':
      return 'border-[#F0B90B]/25 bg-[#F0B90B]/[0.04]';
    default:
      return 'border-[#232830] bg-[#12161E]';
  }
}

function renderDocBlock(block: GuideBlock, idx: number, prefix = '') {
  const anchorId = `${prefix}${block.id}`;

  if (block.type === 'prose') {
    return (
      <section key={idx} id={anchorId} className="scroll-mt-24 space-y-3">
        <h3 className="font-display font-semibold text-[18px] text-[#EAECEF] tracking-tight">
          {block.heading}
        </h3>
        <div className="space-y-3">
          {block.paragraphs.map((p, pIdx) => (
            <p key={pIdx} className="text-[14.5px] leading-[1.75] text-[#B7BDC6]">
              {renderRichText(p)}
            </p>
          ))}
        </div>
      </section>
    );
  }

  if (block.type === 'rules') {
    return (
      <section key={idx} id={anchorId} className="scroll-mt-24 space-y-3">
        <h3 className="font-display font-semibold text-[18px] text-[#EAECEF] tracking-tight">
          {block.title}
        </h3>
        <div className={`rounded-xl border divide-y divide-[#232830]/80 ${toneSurfaceClass(block.tone)}`}>
          {block.items.map((item, iIdx) => (
            <div
              key={iIdx}
              className="px-5 py-3.5 grid grid-cols-1 sm:grid-cols-[190px_1fr] gap-1 sm:gap-5 text-[14px]"
            >
              <dt className={`font-semibold ${toneHeadingClass(block.tone === 'neutral' ? undefined : block.tone)}`}>
                {item.label}
              </dt>
              <dd className="text-[#C7CDD6] leading-relaxed">
                {renderRichText(item.detail)}
              </dd>
            </div>
          ))}
        </div>
      </section>
    );
  }

  if (block.type === 'table') {
    return (
      <section key={idx} id={anchorId} className="scroll-mt-24 space-y-3">
        <h3 className="font-display font-semibold text-[18px] text-[#EAECEF] tracking-tight">
          {block.title}
        </h3>
        <div className="overflow-x-auto rounded-xl border border-[#232830] bg-[#10141B]">
          <table className="w-full text-[13.5px] border-collapse">
            <thead>
              <tr className="bg-[#151A23] border-b border-[#232830] text-[10.5px] font-mono uppercase tracking-wider text-[#848E9C]">
                {block.headers.map((h, hIdx) => (
                  <th
                    key={hIdx}
                    className="px-4 py-3 text-left font-semibold whitespace-nowrap"
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1E232B]">
              {block.rows.map((row, rIdx) => (
                <tr key={rIdx} className="hover:bg-[#161B24] transition-colors">
                  {row.map((cell, cIdx) => (
                    <td
                      key={cIdx}
                      className={`px-4 py-3 align-top leading-relaxed ${
                        cIdx === 0
                          ? 'font-medium text-[#EAECEF] whitespace-nowrap'
                          : 'text-[#B7BDC6] tabular-nums'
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
      </section>
    );
  }

  if (block.type === 'twoCol') {
    return (
      <section key={idx} id={anchorId} className="scroll-mt-24 space-y-3">
        <h3 className="font-display font-semibold text-[18px] text-[#EAECEF] tracking-tight">
          {block.title}
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[block.left, block.right].map((col, cIdx) => (
            <div
              key={cIdx}
              className={`rounded-xl border p-5 space-y-3 ${toneSurfaceClass(col.tone)}`}
            >
              <div className={`text-[13.5px] font-semibold ${toneHeadingClass(col.tone)}`}>
                {col.title}
              </div>
              <ul className="space-y-2.5 text-[13.5px] text-[#C7CDD6]">
                {col.points.map((pt, pIdx) => (
                  <li key={pIdx} className="leading-relaxed">
                    {renderRichText(pt)}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>
    );
  }

  if (block.type === 'callout') {
    return (
      <section key={idx} id={anchorId} className="scroll-mt-24">
        <div className={`rounded-xl border px-5 py-4 space-y-1.5 ${toneSurfaceClass(block.tone)}`}>
          <div className={`text-[13px] font-semibold tracking-tight ${toneHeadingClass(block.tone)}`}>
            {block.title}
          </div>
          <p className="text-[14px] text-[#EAECEF] leading-relaxed">
            {renderRichText(block.body)}
          </p>
        </div>
      </section>
    );
  }

  return (
    <section key={idx} id={anchorId} className="scroll-mt-24 space-y-3">
      <h3 className="font-display font-semibold text-[18px] text-[#EAECEF] tracking-tight">
        {block.title}
      </h3>
      <div className="rounded-xl border border-[#232830] bg-[#12161E] divide-y divide-[#1E232B]">
        {block.items.map((item, iIdx) => (
          <div key={iIdx} className="px-5 py-3.5 flex items-start gap-3.5 text-[14px] text-[#C7CDD6]">
            <span className="font-mono text-[11px] font-semibold text-[#F0B90B] tabular-nums shrink-0 mt-0.5">
              {String(iIdx + 1).padStart(2, '0')}
            </span>
            <span className="leading-relaxed">{renderRichText(item)}</span>
          </div>
        ))}
      </div>
    </section>
  );
}

function DocArticle({
  chapter,
  anchorPrefix = '',
}: {
  chapter: GuideChapter;
  anchorPrefix?: string;
}) {
  return (
    <article className="space-y-7">
      <header className="space-y-3 pb-6 border-b border-[#1E232B]">
        <div className="flex items-center gap-2 text-[11.5px] font-mono text-[#848E9C]">
          <span className="text-[#F0B90B] font-semibold">{chapter.group}</span>
          <span aria-hidden="true">/</span>
          <span className="tabular-nums">Page {chapter.number}</span>
        </div>
        <h2 className="font-display font-bold text-2xl sm:text-[32px] text-[#EAECEF] tracking-tight leading-tight text-balance">
          {chapter.title}
        </h2>
        <p className="text-[15.5px] text-[#9EA7B4] leading-relaxed max-w-2xl">
          {renderRichText(chapter.lead)}
        </p>
      </header>

      <GuideDiagram id={chapter.diagramId} caption={chapter.diagramCaption} />

      <div className="space-y-8">
        {chapter.blocks.map((block, idx) => renderDocBlock(block, idx, anchorPrefix))}
      </div>

      <footer className="pt-5 border-t border-[#1E232B] flex flex-col sm:flex-row sm:items-baseline gap-1.5 sm:gap-4 text-[13.5px]">
        <span className="font-mono text-[10.5px] uppercase tracking-wider text-[#F0B90B] shrink-0">
          Key Takeaway
        </span>
        <span className="text-[#EAECEF] font-medium leading-relaxed">
          {renderRichText(chapter.keyTakeaway)}
        </span>
      </footer>
    </article>
  );
}

export function GuidePage({ onClose }: GuidePageProps) {
  const [activeSlug, setActiveSlug] = useState<string>(BLACKMONEY_GUIDE_CHAPTERS[0].slug);
  const [readerMode, setReaderMode] = useState<ReaderMode>('DOC');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);
  const scrollPaneRef = useRef<HTMLDivElement>(null);

  const filteredChapters = useMemo(
    () => searchGuideChapters(searchQuery),
    [searchQuery]
  );

  const activeIndex = useMemo(() => {
    const idx = BLACKMONEY_GUIDE_CHAPTERS.findIndex((c) => c.slug === activeSlug);
    return idx >= 0 ? idx : 0;
  }, [activeSlug]);

  const activeChapter = BLACKMONEY_GUIDE_CHAPTERS[activeIndex];
  const prevChapter = activeIndex > 0 ? BLACKMONEY_GUIDE_CHAPTERS[activeIndex - 1] : null;
  const nextChapter =
    activeIndex < TOTAL_GUIDE_CHAPTERS - 1 ? BLACKMONEY_GUIDE_CHAPTERS[activeIndex + 1] : null;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (mobileMenuOpen) {
          setMobileMenuOpen(false);
        } else if (searchQuery) {
          setSearchQuery('');
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, mobileMenuOpen, searchQuery]);

  const selectChapter = (slug: string) => {
    setActiveSlug(slug);
    setReaderMode('DOC');
    setMobileMenuOpen(false);
    if (scrollPaneRef.current) {
      scrollPaneRef.current.scrollTo({ top: 0, behavior: 'auto' });
    }
  };

  const scrollToSection = (sectionId: string) => {
    const el = document.getElementById(sectionId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const renderSidebarNav = () => (
    <div className="space-y-6">
      {GUIDE_GROUPS.map((group) => {
        const items = filteredChapters.filter((ch) => ch.group === group);
        if (items.length === 0) return null;
        return (
          <div key={group} className="space-y-1.5">
            <div className="px-3 text-[10.5px] font-mono font-semibold uppercase tracking-wider text-[#6E7785]">
              {group}
            </div>
            <ul className="space-y-0.5">
              {items.map((ch) => {
                const isActive = readerMode === 'DOC' && ch.slug === activeChapter.slug;
                return (
                  <li key={ch.slug}>
                    <button
                      type="button"
                      onClick={() => selectChapter(ch.slug)}
                      className={`w-full px-3 py-2 rounded-lg text-left text-[13px] flex items-center gap-2.5 cursor-pointer transition-colors ${
                        isActive
                          ? 'bg-[#F0B90B]/10 text-[#F0B90B] font-semibold'
                          : 'text-[#9EA7B4] hover:text-[#EAECEF] hover:bg-[#151A23]'
                      }`}
                    >
                      <span
                        className={`font-mono text-[11px] tabular-nums shrink-0 ${
                          isActive ? 'text-[#F0B90B]' : 'text-[#5E6673]'
                        }`}
                      >
                        {ch.number}
                      </span>
                      <span className="truncate">{ch.shortLabel}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}

      {filteredChapters.length === 0 && (
        <div className="px-3 py-6 text-xs text-[#848E9C] space-y-2">
          <p>No pages match &ldquo;{searchQuery}&rdquo;.</p>
          <button
            type="button"
            onClick={() => setSearchQuery('')}
            className="text-[#F0B90B] hover:underline cursor-pointer"
          >
            Clear search
          </button>
        </div>
      )}
    </div>
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="EthicX Analysis Guide"
      className="fixed inset-0 z-50 bg-[#0B0E11] text-[#EAECEF] flex flex-col"
    >
      {/* Top Bar */}
      <header className="h-14 shrink-0 border-b border-[#1E232B] bg-[#0F131A]/95 backdrop-blur-sm px-4 lg:px-6 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-label="Toggle guide menu"
            className="lg:hidden h-8 w-8 rounded-lg border border-[#232830] bg-[#14181F] text-[#B7BDC6] hover:text-[#EAECEF] inline-flex items-center justify-center cursor-pointer shrink-0"
          >
            {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </button>

          <div className="flex items-center gap-2 min-w-0">
            <BookOpen className="w-4 h-4 text-[#F0B90B] shrink-0" />
            <span className="font-display font-bold text-sm text-[#EAECEF] tracking-tight whitespace-nowrap">
              ETHICX ANALYSIS
            </span>
            <span className="text-[#3C4450]" aria-hidden="true">
              /
            </span>
            <span className="text-sm text-[#9EA7B4] whitespace-nowrap truncate">
              Guide
            </span>
          </div>
        </div>

        {/* Search */}
        <div className="hidden md:flex items-center flex-1 max-w-sm relative">
          <Search className="w-3.5 h-3.5 text-[#6E7785] absolute left-3 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search guide..."
            aria-label="Search guide"
            className="w-full h-8 pl-9 pr-8 rounded-lg bg-[#14181F] border border-[#232830] text-xs text-[#EAECEF] placeholder-[#6E7785] focus:outline-none focus:border-[#F0B90B]/60 transition-colors"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear search"
              className="absolute right-2.5 text-[#6E7785] hover:text-[#EAECEF] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Right Controls */}
        <div className="flex items-center gap-2.5 shrink-0">
          <div className="hidden sm:flex items-center p-0.5 rounded-lg bg-[#14181F] border border-[#232830] text-[11px]">
            <button
              type="button"
              onClick={() => setReaderMode('DOC')}
              className={`h-6.5 px-2.5 rounded-md font-medium cursor-pointer transition-colors whitespace-nowrap ${
                readerMode === 'DOC'
                  ? 'bg-[#232934] text-[#EAECEF]'
                  : 'text-[#848E9C] hover:text-[#EAECEF]'
              }`}
            >
              Page
            </button>
            <button
              type="button"
              onClick={() => setReaderMode('ALL')}
              className={`h-6.5 px-2.5 rounded-md font-medium cursor-pointer transition-colors whitespace-nowrap ${
                readerMode === 'ALL'
                  ? 'bg-[#232934] text-[#EAECEF]'
                  : 'text-[#848E9C] hover:text-[#EAECEF]'
              }`}
            >
              Full Guide
            </button>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="tactile-key h-8 px-3 rounded-lg text-xs font-medium text-[#EAECEF] hover:text-[#FCD535] inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-[#F0B90B] shrink-0" />
            <span>Back to Chart</span>
          </button>
        </div>
      </header>

      {/* Main 3-Column Body */}
      <div className="flex-1 min-h-0 flex relative">
        {/* Left Navigation Menu */}
        <aside className="hidden lg:flex flex-col w-64 shrink-0 border-r border-[#1E232B] bg-[#0D1117] px-3 py-6 overflow-y-auto">
          {renderSidebarNav()}
        </aside>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="lg:hidden fixed inset-0 top-14 z-40 flex">
            <aside className="w-72 max-w-[82vw] bg-[#0D1117] border-r border-[#1E232B] px-3 py-5 overflow-y-auto space-y-5 shadow-2xl">
              <div className="relative px-1">
                <Search className="w-3.5 h-3.5 text-[#6E7785] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search guide..."
                  className="w-full h-9 pl-9 pr-3 rounded-lg bg-[#14181F] border border-[#232830] text-xs text-[#EAECEF] placeholder-[#6E7785] focus:outline-none focus:border-[#F0B90B]/60"
                />
              </div>
              {renderSidebarNav()}
            </aside>
            <button
              type="button"
              aria-label="Close guide menu"
              onClick={() => setMobileMenuOpen(false)}
              className="flex-1 bg-black/60 cursor-pointer"
            />
          </div>
        )}

        {/* Reading Area */}
        <div
          ref={scrollPaneRef}
          className="flex-1 min-w-0 overflow-y-auto bg-[#0B0E11]"
        >
          <div className="mx-auto w-full max-w-[800px] px-5 sm:px-8 lg:px-10 py-8 sm:py-10">
            {readerMode === 'DOC' ? (
              <>
                <DocArticle chapter={activeChapter} />

                <nav
                  aria-label="Page navigation"
                  className="mt-10 pt-6 border-t border-[#1E232B] grid grid-cols-1 sm:grid-cols-2 gap-3"
                >
                  {prevChapter ? (
                    <button
                      type="button"
                      onClick={() => selectChapter(prevChapter.slug)}
                      className="group p-4 rounded-xl border border-[#232830] bg-[#10141B] hover:border-[#3A4352] text-left cursor-pointer transition-colors"
                    >
                      <div className="flex items-center gap-1 text-[11px] font-mono text-[#6E7785] mb-1">
                        <ChevronLeft className="w-3.5 h-3.5" />
                        <span>Previous</span>
                      </div>
                      <div className="text-sm font-semibold text-[#EAECEF] group-hover:text-[#F0B90B] transition-colors truncate">
                        {prevChapter.shortLabel}
                      </div>
                    </button>
                  ) : (
                    <div />
                  )}

                  {nextChapter && (
                    <button
                      type="button"
                      onClick={() => selectChapter(nextChapter.slug)}
                      className="group p-4 rounded-xl border border-[#232830] bg-[#10141B] hover:border-[#3A4352] text-right cursor-pointer transition-colors"
                    >
                      <div className="flex items-center justify-end gap-1 text-[11px] font-mono text-[#6E7785] mb-1">
                        <span>Next</span>
                        <ChevronRight className="w-3.5 h-3.5" />
                      </div>
                      <div className="text-sm font-semibold text-[#EAECEF] group-hover:text-[#F0B90B] transition-colors truncate">
                        {nextChapter.shortLabel}
                      </div>
                    </button>
                  )}
                </nav>
              </>
            ) : (
              <div className="space-y-16">
                {BLACKMONEY_GUIDE_CHAPTERS.map((ch) => (
                  <div
                    key={ch.slug}
                    className="pb-14 border-b border-[#1E232B] last:border-b-0 last:pb-0"
                  >
                    <DocArticle chapter={ch} anchorPrefix={`${ch.slug}-`} />
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right Outline */}
        <aside className="hidden xl:block w-56 shrink-0 border-l border-[#1E232B] bg-[#0B0E11] px-5 py-10 overflow-y-auto">
          {readerMode === 'DOC' ? (
            <div className="space-y-3">
              <div className="text-[10.5px] font-mono font-semibold uppercase tracking-wider text-[#6E7785]">
                On this page
              </div>
              <ul className="space-y-2 border-l border-[#1E232B] pl-3">
                {activeChapter.blocks.map((block) => (
                  <li key={block.id}>
                    <button
                      type="button"
                      onClick={() => scrollToSection(block.id)}
                      className="text-left text-xs text-[#848E9C] hover:text-[#EAECEF] leading-snug cursor-pointer transition-colors"
                    >
                      {getBlockHeading(block)}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="text-[10.5px] font-mono font-semibold uppercase tracking-wider text-[#6E7785]">
                Contents
              </div>
              <ul className="space-y-2 border-l border-[#1E232B] pl-3">
                {BLACKMONEY_GUIDE_CHAPTERS.map((ch) => (
                  <li key={ch.slug}>
                    <button
                      type="button"
                      onClick={() => selectChapter(ch.slug)}
                      className="text-left text-xs text-[#848E9C] hover:text-[#EAECEF] leading-snug cursor-pointer transition-colors"
                    >
                      {ch.number}. {ch.shortLabel}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}

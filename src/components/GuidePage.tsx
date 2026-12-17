import { useEffect, useRef, useState, Fragment, type ReactNode } from 'react';
import {
  ArrowLeft,
  BookOpen,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import {
  BLACKMONEY_GUIDE_CHAPTERS,
  GuideDiagram,
  TOTAL_GUIDE_CHAPTERS,
  type GuideBlock,
  type GuideChapter,
  type GuideTone,
} from '../data/blackmoneyBook';

interface GuidePageProps {
  onClose: () => void;
}

type ReaderMode = 'CHAPTER' | 'ALL';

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
    case 'blue':
      return 'border-[#38BDF8]/35 bg-[#38BDF8]/5';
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
          <p key={pIdx} className="text-xs leading-relaxed text-[#B7BDC6]">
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
      <div key={idx} className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <div
          className={`rounded-lg border p-3 space-y-2 ${toneFrameClass(
            block.left.tone ?? 'neutral'
          )}`}
        >
          <div
            className={`text-[11px] font-mono font-bold uppercase tracking-wider ${toneHeadingClass(
              block.left.tone ?? 'neutral'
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
          className={`rounded-lg border p-3 space-y-2 ${toneFrameClass(
            block.right.tone ?? 'gold'
          )}`}
        >
          <div
            className={`text-[11px] font-mono font-bold uppercase tracking-wider ${toneHeadingClass(
              block.right.tone ?? 'gold'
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

function GuideChapterCard({ chapter }: { chapter: GuideChapter }) {
  return (
    <article className="slab-surface rounded-xl overflow-hidden">
      <div className="px-4 py-3 bg-[#181D25] border-b border-[#2B3139] flex items-center justify-between gap-2">
        <span className="text-[11px] font-mono font-semibold uppercase tracking-wider text-[#F0B90B]">
          {chapter.partLabel}
        </span>
        <span className="text-[11px] font-mono tabular-nums text-[#848E9C]">
          {chapter.number} / {String(TOTAL_GUIDE_CHAPTERS).padStart(2, '0')}
        </span>
      </div>

      <div className="p-4 space-y-3.5">
        <div className="space-y-1">
          <h2 className="font-display font-bold text-base text-[#EAECEF] tracking-tight">
            {chapter.title}
          </h2>
          <p className="text-xs text-[#B7BDC6] leading-relaxed">
            {renderRichText(chapter.lead)}
          </p>
        </div>

        {chapter.diagramId && (
          <GuideDiagram id={chapter.diagramId} caption={chapter.diagramCaption} />
        )}

        <div className="space-y-3">
          {chapter.blocks.map((block, idx) => renderGuideBlock(block, idx))}
        </div>
      </div>
    </article>
  );
}

export function GuidePage({ onClose }: GuidePageProps) {
  const [chapterIndex, setChapterIndex] = useState<number>(0);
  const [readerMode, setReaderMode] = useState<ReaderMode>('CHAPTER');
  const topRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'ArrowRight') {
        setChapterIndex((i) => Math.min(TOTAL_GUIDE_CHAPTERS - 1, i + 1));
      } else if (e.key === 'ArrowLeft') {
        setChapterIndex((i) => Math.max(0, i - 1));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  useEffect(() => {
    if (topRef.current) {
      topRef.current.scrollIntoView({ behavior: 'auto', block: 'start' });
    }
  }, [chapterIndex, readerMode]);

  const activeChapter =
    BLACKMONEY_GUIDE_CHAPTERS[
      Math.max(0, Math.min(TOTAL_GUIDE_CHAPTERS - 1, chapterIndex))
    ];

  const selectChapter = (idx: number) => {
    setChapterIndex(Math.max(0, Math.min(TOTAL_GUIDE_CHAPTERS - 1, idx)));
    setReaderMode('CHAPTER');
  };

  return (
    <section
      aria-label="BLACKMONEY Beginner Guide"
      className="w-full min-w-0 flex flex-col gap-2.5"
    >
      <div ref={topRef} />

      {/* Header & Topic Tabs (Compact 600px Frame) */}
      <div className="slab-surface rounded-xl overflow-hidden">
        <div className="px-3.5 py-2.5 bg-[#181D25] border-b border-[#2B3139] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={onClose}
              className="tactile-key h-7 px-2.5 rounded-lg text-[11px] font-medium text-[#EAECEF] hover:text-[#FCD535] inline-flex items-center gap-1 whitespace-nowrap cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5 text-[#F0B90B] shrink-0" />
              <span>Back</span>
            </button>
            <BookOpen className="w-4 h-4 text-[#F0B90B] shrink-0" />
            <h1 className="font-display font-bold text-sm text-[#EAECEF] truncate">
              Platform Guide
            </h1>
          </div>

          <div className="flex items-center recessed-well p-0.5 rounded-lg text-[11px] shrink-0">
            <button
              type="button"
              onClick={() => setReaderMode('CHAPTER')}
              className={`h-6 px-2.5 rounded-md font-medium cursor-pointer transition-colors whitespace-nowrap ${
                readerMode === 'CHAPTER'
                  ? 'tactile-key text-[#F0B90B] font-semibold'
                  : 'text-[#848E9C] hover:text-[#EAECEF]'
              }`}
            >
              Topics
            </button>
            <button
              type="button"
              onClick={() => setReaderMode('ALL')}
              className={`h-6 px-2.5 rounded-md font-medium cursor-pointer transition-colors whitespace-nowrap ${
                readerMode === 'ALL'
                  ? 'tactile-key text-[#F0B90B] font-semibold'
                  : 'text-[#848E9C] hover:text-[#EAECEF]'
              }`}
            >
              Read All
            </button>
          </div>
        </div>

        {/* Clean Topic Switcher */}
        <div className="px-3 py-2 bg-[#14181F] grid grid-cols-5 recessed-well gap-1">
          {BLACKMONEY_GUIDE_CHAPTERS.map((ch, idx) => {
            const isActive = readerMode === 'CHAPTER' && idx === chapterIndex;
            return (
              <button
                key={ch.number}
                type="button"
                onClick={() => selectChapter(idx)}
                className={`h-8 px-1.5 rounded-md text-[11px] font-medium inline-flex items-center justify-center gap-1 whitespace-nowrap cursor-pointer transition-colors ${
                  isActive
                    ? 'tactile-key text-[#F0B90B] font-semibold'
                    : 'text-[#848E9C] hover:text-[#EAECEF]'
                }`}
              >
                <span className="font-mono tabular-nums text-[10px] opacity-75">
                  {ch.number}
                </span>
                <span>{ch.shortLabel}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Chapter Content */}
      {readerMode === 'CHAPTER' ? (
        <GuideChapterCard chapter={activeChapter} />
      ) : (
        <div className="flex flex-col gap-2.5">
          {BLACKMONEY_GUIDE_CHAPTERS.map((ch) => (
            <GuideChapterCard key={ch.number} chapter={ch} />
          ))}
        </div>
      )}

      {/* Clean Bottom Pagination */}
      {readerMode === 'CHAPTER' && (
        <div className="slab-surface rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs">
          <button
            type="button"
            disabled={chapterIndex <= 0}
            onClick={() => selectChapter(chapterIndex - 1)}
            className="tactile-key h-8 px-3 rounded-lg text-[#EAECEF] font-medium inline-flex items-center gap-1 cursor-pointer disabled:opacity-40 whitespace-nowrap"
          >
            <ChevronLeft className="w-3.5 h-3.5 text-[#F0B90B]" />
            <span>Previous</span>
          </button>

          <span className="font-mono text-[11px] text-[#848E9C] tabular-nums">
            Topic {activeChapter.number} of {String(TOTAL_GUIDE_CHAPTERS).padStart(2, '0')}
          </span>

          <button
            type="button"
            disabled={chapterIndex >= TOTAL_GUIDE_CHAPTERS - 1}
            onClick={() => selectChapter(chapterIndex + 1)}
            className="tactile-key h-8 px-3 rounded-lg text-[#EAECEF] font-medium inline-flex items-center gap-1 cursor-pointer disabled:opacity-40 whitespace-nowrap"
          >
            <span>Next</span>
            <ChevronRight className="w-3.5 h-3.5 text-[#F0B90B]" />
          </button>
        </div>
      )}
    </section>
  );
}

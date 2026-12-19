import { BLACKMONEY_GUIDE_CHAPTERS } from './chapters';
import type { GuideChapter, GuideGroup } from './types';

export type {
  GuideBlock,
  GuideChapter,
  GuideDiagramId,
  GuideGroup,
  GuideTone,
} from './types';
export { GuideDiagram } from './diagrams';
export { BLACKMONEY_GUIDE_CHAPTERS };

export const GUIDE_GROUPS: GuideGroup[] = [
  'Getting Started',
  'Trading Decisions',
  'Account & Plans',
];

export const TOTAL_GUIDE_CHAPTERS = BLACKMONEY_GUIDE_CHAPTERS.length;

export function getBlockHeading(block: GuideChapter['blocks'][number]): string {
  if (block.type === 'prose') return block.heading;
  return block.title;
}

export function searchGuideChapters(query: string): GuideChapter[] {
  const q = query.trim().toLowerCase();
  if (!q) return BLACKMONEY_GUIDE_CHAPTERS;

  return BLACKMONEY_GUIDE_CHAPTERS.filter((ch) => {
    if (
      ch.number.toLowerCase().includes(q) ||
      ch.group.toLowerCase().includes(q) ||
      ch.shortLabel.toLowerCase().includes(q) ||
      ch.title.toLowerCase().includes(q) ||
      ch.lead.toLowerCase().includes(q) ||
      ch.keyTakeaway.toLowerCase().includes(q)
    ) {
      return true;
    }

    for (const block of ch.blocks) {
      if (block.type === 'prose') {
        if (
          block.heading.toLowerCase().includes(q) ||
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
          block.title.toLowerCase().includes(q) ||
          block.headers.some((h) => h.toLowerCase().includes(q)) ||
          block.rows.some((r) => r.some((cell) => cell.toLowerCase().includes(q)))
        ) {
          return true;
        }
      } else if (block.type === 'twoCol') {
        if (
          block.title.toLowerCase().includes(q) ||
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

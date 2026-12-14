export type GuideDiagramId =
  | 'platform-map'
  | 'chart-structure'
  | 'volume-pool-guide'
  | 'trap-vs-close'
  | 'risky-counter-play'
  | 'calculator-risk';

export type GuideTone = 'gold' | 'green' | 'red' | 'amber' | 'neutral';

export type GuideBlock =
  | {
      type: 'prose';
      heading?: string;
      paragraphs: string[];
    }
  | {
      type: 'rules';
      title: string;
      tone?: GuideTone;
      items: Array<{ label: string; detail: string }>;
    }
  | {
      type: 'table';
      title?: string;
      headers: string[];
      rows: string[][];
    }
  | {
      type: 'twoCol';
      left: { title: string; tone?: GuideTone; points: string[] };
      right: { title: string; tone?: GuideTone; points: string[] };
    }
  | {
      type: 'callout';
      title: string;
      tone: GuideTone;
      body: string;
    }
  | {
      type: 'checklist';
      title: string;
      items: string[];
    };

export interface GuideChapter {
  number: string;
  partLabel: string;
  kicker: string;
  title: string;
  lead: string;
  diagramId?: GuideDiagramId;
  diagramCaption?: string;
  blocks: GuideBlock[];
  keyTakeaway: string;
}

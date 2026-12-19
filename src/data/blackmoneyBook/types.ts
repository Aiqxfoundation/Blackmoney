export type GuideDiagramId =
  | 'platform-architecture'
  | 'daily-lock-cycle'
  | 'mtf-alignment'
  | 'signal-lifecycle'
  | 'risk-geometry'
  | 'vault-blueprint'
  | 'tier-architecture';

export type GuideTone = 'gold' | 'green' | 'blue' | 'red' | 'amber' | 'neutral';

export type GuideGroup = 'Getting Started' | 'Trading Decisions' | 'Account & Plans';

export type GuideBlock =
  | {
      type: 'prose';
      id: string;
      heading: string;
      paragraphs: string[];
    }
  | {
      type: 'rules';
      id: string;
      title: string;
      tone?: GuideTone;
      items: Array<{ label: string; detail: string }>;
    }
  | {
      type: 'table';
      id: string;
      title: string;
      headers: string[];
      rows: string[][];
    }
  | {
      type: 'twoCol';
      id: string;
      title: string;
      left: { title: string; tone?: GuideTone; points: string[] };
      right: { title: string; tone?: GuideTone; points: string[] };
    }
  | {
      type: 'callout';
      id: string;
      title: string;
      tone: GuideTone;
      body: string;
    }
  | {
      type: 'checklist';
      id: string;
      title: string;
      items: string[];
    };

export interface GuideChapter {
  slug: string;
  number: string;
  group: GuideGroup;
  shortLabel: string;
  title: string;
  lead: string;
  diagramId: GuideDiagramId;
  diagramCaption: string;
  blocks: GuideBlock[];
  keyTakeaway: string;
}

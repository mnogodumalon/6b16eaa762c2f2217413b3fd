/**
 * useRepertoireAbstimmungPage — the workings of the public page „repertoire-abstimmung“, generated from the plan.
 *
 * Alle Sängerinnen und Sänger öffnen denselben Link, tragen Vornamen, Nachnamen und Stimmlage ein und antworten für jedes Stück der aktuellen Stückliste mit Ja, Nein oder Wenn nötig. Die Seite zeigt je Stück (Titel, Komponist, Epoche, Schwierigkeit), wie viele mit Ja gestimmt haben, aber nie wer. Alle Beschriftungen sind auf Deutsch.
 *
 * A surface draws what this returns and nothing else: it loads no config, makes no port,
 * reads no link and sends nothing itself.
 *
 *   const page = useRepertoireAbstimmungPage();
 *   switch (page.state) { case 'open': …; case 'sent': …; case 'closed': …; … }
 *
 * States: loading · unavailable (not published, or it could not be read — `retry`) ·
 * missing-link (opened without its record) · empty (nothing to answer yet) · open (the
 * visitor answers) · sent (this device has answered) · closed (the result).
 */
import { useOptionVote, VOTES, type JourneyRecord, type OptionVoteView } from '@/lib/journey';
import type { PublicPageBase } from '@/lib/journey/usePublicPage';
import { frameHeading, frameState, usePageFacts, usePageFrame } from '@/lib/journey/pageFrame';

export const RepertoireAbstimmungSlug = 'repertoire-abstimmung';

export type RepertoireAbstimmungState = 'loading' | 'unavailable' | 'missing-link' | 'empty' | 'open' | 'sent' | 'closed';
export type RepertoireAbstimmungFactKey = never;

export interface RepertoireAbstimmungFact {
  key: RepertoireAbstimmungFactKey;
  /** the field's label in the structure */
  label: string;
  /** the value as text (dates and choices formatted); never empty — an empty field is no fact */
  text: string;
}

export interface RepertoireAbstimmungPage {
  state: RepertoireAbstimmungState;
  /** the link record's name, else the page's own title */
  heading: string;
  /** the page's sentence under the heading (the owner's words, Seitenverwaltung) */
  lead: string;
  /** what the page says about its link record, in the plan's order; only filled fields */
  facts: RepertoireAbstimmungFact[];
  fact(key: RepertoireAbstimmungFactKey): string;
  /** the link record, once read */
  record: JourneyRecord | null;
  /** the vote: options, everybody's answers, the visitor's input and send, what this device sent */
  vote: OptionVoteView;
  retry(): void;
  base: PublicPageBase;
}

const FACTS: Array<{ key: RepertoireAbstimmungFactKey; label: string }> = [];

export function useRepertoireAbstimmungPage(): RepertoireAbstimmungPage {
  // the frame (base, door); the vote reads its link record itself (its parent), the frame says its facts
  const frame = usePageFrame(RepertoireAbstimmungSlug, null);
  const { base } = frame;
  const vote = useOptionVote({ port: base.port, vote: VOTES[RepertoireAbstimmungSlug], parentId: base.linkedId, draftKey: RepertoireAbstimmungSlug });
  const record = vote.parent;
  const { facts, fact } = usePageFacts(record, FACTS);
  const state: RepertoireAbstimmungState = frameState(base, frame.head)
    ?? (vote.status === 'loading' ? 'loading'
      : vote.status === 'error' ? 'unavailable'
        : vote.status === 'empty' ? 'empty'
          : vote.status === 'closed' ? 'closed'
            : vote.status === 'done' ? 'sent' : 'open');
  return {
    state,
    heading: frameHeading(base, record, null),
    lead: base.description,
    facts,
    fact,
    record,
    vote,
    retry: vote.reload,
    base,
  };
}

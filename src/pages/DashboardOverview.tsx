import { useMemo } from 'react';
import { IconPlus, IconMusic, IconUsers, IconChecks } from '@tabler/icons-react';
import type { DashboardData } from '@/hooks/useDashboardData';
import { useEntityCrud } from '@/components/EntityCrud';
import type { EnrichedAntwortenZurAbstimmung } from '@/types/enriched';
import { extractRecordId } from '@/services/livingAppsService';
import { lookupKey } from '@/lib/formatters';
import { submissionsOf } from '@/lib/journey';
import { tx, appLabel } from '@/i18n';
import { useClock, gruss, namen } from '@/lib/polish';
import { countOf } from '@/config/plan';
import { DashboardGrid } from '@/components/DashboardGrid';
import { StatStrip, StatStripItem } from '@/components/StatCard';
import { Button } from '@/components/ui/button';
import { ChartWidget, type ChartRow } from '@/components/widgets/ChartWidget';
import { RepertoireAbstimmungQr } from '@/components/widgets/JoinQr';

export default function DashboardOverview({ data }: { data: DashboardData }) {
  const { stueckliste, saengerinnenUndSaenger, antwortenZurAbstimmung, saengerinnenUndSaengerMap } = data;
  const crud = useEntityCrud(data);
  const antworten = crud.enriched.antwortenZurAbstimmung;
  const clock = useClock();

  // Stimmen je Stück (Ja / Wenn nötig / Nein)
  const perPiece = useMemo(() => {
    const counts = new Map<string, { ja: number; vielleicht: number; nein: number }>();
    for (const a of antwortenZurAbstimmung) {
      const id = extractRecordId(a.fields.stueck);
      if (!id) continue;
      const c = counts.get(id) ?? { ja: 0, vielleicht: 0, nein: 0 };
      const k = lookupKey(a.fields.antwort);
      if (k === 'ja') c.ja++;
      else if (k === 'wenn_noetig') c.vielleicht++;
      else if (k === 'nein') c.nein++;
      counts.set(id, c);
    }
    return stueckliste
      .map(s => ({ s, c: counts.get(s.record_id) ?? { ja: 0, vielleicht: 0, nein: 0 } }))
      .sort((a, b) => b.c.ja - a.c.ja || b.c.vielleicht - a.c.vielleicht);
  }, [stueckliste, antwortenZurAbstimmung]);

  const submissions = submissionsOf(antwortenZurAbstimmung, { names: [] }).length;

  const jaRows = useMemo<ChartRow<EnrichedAntwortenZurAbstimmung>[]>(
    () => antworten
      .filter(a => lookupKey(a.fields.antwort) === 'ja')
      .map(a => ({ id: `antwort:${a.record_id}`, data: a })),
    [antworten],
  );
  const allRows = useMemo<ChartRow<EnrichedAntwortenZurAbstimmung>[]>(
    () => antworten.map(a => ({ id: `antwort:${a.record_id}`, data: a })),
    [antworten],
  );

  const stimmlageOf = (a: EnrichedAntwortenZurAbstimmung) => {
    const id = extractRecordId(a.fields.stimmabgabe);
    return id ? saengerinnenUndSaengerMap.get(id)?.fields.stimmlage ?? null : null;
  };

  const top = perPiece.filter(p => p.c.ja > 0).slice(0, 2).map(p => p.s.fields.titel ?? '');
  const context = antwortenZurAbstimmung.length === 0
    ? tx`Noch hat niemand abgestimmt — teile den Link mit dem Chor.`
    : top.length > 0
      ? tx`${namen(top)} liegen bei den Ja-Stimmen vorn.`
      : tx`Es gibt Antworten, aber noch keine Ja-Stimmen.`;

  const openPiece = (id: string) => {
    const r = stueckliste.find(s => s.record_id === id);
    if (r) crud.stueckliste.openDetail(r);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold">{gruss(clock)}</h1>
          <p className="text-muted-foreground">{context}</p>
        </div>
        {crud.stueckliste.canWrite && (
          <Button onClick={() => crud.stueckliste.openCreate({})}>
            <IconPlus size={16} className="shrink-0" />
            <span>{tx('Stück hinzufügen')}</span>
          </Button>
        )}
      </div>

      <DashboardGrid
        variant="wide"
        kpis={
          <StatStrip>
            <StatStripItem
              title={appLabel('stueckliste')}
              value={stueckliste.length}
              icon={<IconMusic size={18} className="text-muted-foreground" />}
            />
            <StatStripItem
              title={tx('Abgegebene Stimmzettel')}
              value={submissions}
              icon={<IconChecks size={18} className="text-muted-foreground" />}
            />
            <StatStripItem
              title={appLabel('saengerinnen_und_saenger')}
              value={saengerinnenUndSaenger.length}
              icon={<IconUsers size={18} className="text-muted-foreground" />}
            />
          </StatStrip>
        }
        primary={
          <ChartWidget<EnrichedAntwortenZurAbstimmung>
            title={tx('Ja-Stimmen je Stück')}
            rows={jaRows}
            dimension={{ kind: 'category', accessor: r => r.data.stueckName, label: tx('Stück') }}
            measure={{ aggregate: 'sum', label: tx('Ja-Stimmen'), value: () => 1, format: 'number' }}
          />
        }
        aside={
          <>
            <ChartWidget<EnrichedAntwortenZurAbstimmung>
              title={tx('Antworten nach Stimmlage')}
              rows={allRows}
              dimension={{ kind: 'category', accessor: r => stimmlageOf(r.data), label: tx('Stimmlage'), mark: 'donut' }}
            />
            <div className="overflow-hidden rounded-[27px] bg-card px-6 py-5 shadow-lg">
              <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
                {appLabel('stueckliste')}
              </h3>
              {perPiece.length === 0 ? (
                <p className="mt-3 text-sm text-muted-foreground">{tx('Noch keine Stücke — füge das erste hinzu.')}</p>
              ) : (
                <ul className="mt-2 divide-y divide-border">
                  {perPiece.map(({ s, c }) => (
                    <li key={s.record_id}>
                      <button
                        type="button"
                        onClick={() => openPiece(s.record_id)}
                        className="flex w-full items-center justify-between gap-3 py-2 text-left"
                      >
                        <span className="min-w-0">
                          <span className="block truncate text-sm font-medium">{s.fields.titel}</span>
                          <span className="block truncate text-xs text-muted-foreground">{s.fields.komponist}</span>
                        </span>
                        <span className="shrink-0 text-xs text-muted-foreground">
                          <b className="text-emerald-600">{c.ja}</b> {tx('Ja')} · {c.vielleicht} {tx('Wenn nötig')} · {c.nein} {tx('Nein')}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div className="flex flex-col items-center gap-3 overflow-hidden rounded-[27px] bg-card px-6 py-5 text-center shadow-lg">
              <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
                {tx('Link zur Abstimmung')}
              </h3>
              <RepertoireAbstimmungQr size={160} showLink />
              <p className="text-xs text-muted-foreground">
                {countOf('antworten_zur_abstimmung', submissions, tx('Stimmzettel'))}
              </p>
            </div>
          </>
        }
      />
      {crud.surfaces}
    </div>
  );
}

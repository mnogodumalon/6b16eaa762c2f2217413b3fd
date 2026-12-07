import type { EnrichedAntwortenZurAbstimmung } from '@/types/enriched';
import type { AntwortenZurAbstimmung, SaengerinnenUndSaenger, Stueckliste } from '@/types/app';
import { extractRecordId } from '@/services/livingAppsService';
import { displayPart } from '@/lib/journey/rules';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function resolveDisplay(url: unknown, map: Map<string, any>, ...fields: string[]): string {
  if (!url) return '';
  const id = extractRecordId(url);
  if (!id) return '';
  const r = map.get(id);
  if (!r) return '';
  return fields.map(f => displayPart(r.fields[f])).filter(Boolean).join(' ').trim();
}

interface AntwortenZurAbstimmungMaps {
  saengerinnenUndSaengerMap: Map<string, SaengerinnenUndSaenger>;
  stuecklisteMap: Map<string, Stueckliste>;
}

export function enrichAntwortenZurAbstimmung(
  antwortenZurAbstimmung: AntwortenZurAbstimmung[],
  maps: AntwortenZurAbstimmungMaps
): EnrichedAntwortenZurAbstimmung[] {
  return antwortenZurAbstimmung.map(r => ({
    ...r,
    stimmabgabeName: resolveDisplay(r.fields.stimmabgabe, maps.saengerinnenUndSaengerMap, 'vorname', 'nachname'),
    stueckName: resolveDisplay(r.fields.stueck, maps.stuecklisteMap, 'titel'),
  }));
}

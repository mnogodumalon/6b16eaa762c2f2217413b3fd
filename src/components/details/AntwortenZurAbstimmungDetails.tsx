import type { AntwortenZurAbstimmung, SaengerinnenUndSaenger, Stueckliste } from '@/types/app';
import { APP_IDS } from '@/types/app';
import { extractRecordId } from '@/services/livingAppsService';
import {
  RecordSection, RecordField, RecordRelation, RecordAttachments,
} from '@/components/widgets/RecordView';
import { t, appLabel, fieldLabel } from '@/i18n';
import { usePermissions } from '@/lib/permissions';
import { displayNameOf } from '@/lib/journey/rules';

export interface AntwortenZurAbstimmungDetailsProps {
  /** Der Record — enriched oder roh; alle Felder werden hier gerendert. */
  record: AntwortenZurAbstimmung;
  /** N:1-Ziel „SaengerinnenUndSaenger": volle Liste (Hook-Array) — der Block löst Name + Schlüsselfelder selbst auf. */
  saengerinnenUndSaengerList: SaengerinnenUndSaenger[];
  /** Klick auf die SaengerinnenUndSaenger-Relation → overlay.push auf dessen Detail. */
  onOpenSaengerinnenUndSaenger?: (record: SaengerinnenUndSaenger) => void;
  /** N:1-Ziel „Stueckliste": volle Liste (Hook-Array) — der Block löst Name + Schlüsselfelder selbst auf. */
  stuecklisteList: Stueckliste[];
  /** Klick auf die Stueckliste-Relation → overlay.push auf dessen Detail. */
  onOpenStueckliste?: (record: Stueckliste) => void;
}

export function AntwortenZurAbstimmungDetails({
  record,
  saengerinnenUndSaengerList,
  onOpenSaengerinnenUndSaenger,
  stuecklisteList,
  onOpenStueckliste,
}: AntwortenZurAbstimmungDetailsProps) {
  // attachments are a write to this record — read-only without the platform right
  const perms = usePermissions();
  const stimmabgabeTarget = saengerinnenUndSaengerList.find(r => r.record_id === extractRecordId(record.fields.stimmabgabe));
  const stueckTarget = stuecklisteList.find(r => r.record_id === extractRecordId(record.fields.stueck));
  return (
    <>
      <RecordSection title={t('details')} cols={2}>
        <RecordField label={fieldLabel('antworten_zur_abstimmung', 'antwort')} value={record.fields.antwort} format="pill" />
      </RecordSection>

      {/* N:1 — verknüpfte Records: IMMER klickbar, nie eine Text-Sackgasse. */}
      <RecordSection title={t('relations')} cols={2}>
        <RecordRelation
          label={fieldLabel('antworten_zur_abstimmung', 'stimmabgabe')}
          name={stimmabgabeTarget ? (displayNameOf('saengerinnen_und_saenger', stimmabgabeTarget.fields as Record<string, unknown>) || '—') : '—'}
          meta={[stimmabgabeTarget?.fields.nachname].filter(Boolean).join(' · ') || undefined}
          onClick={stimmabgabeTarget && onOpenSaengerinnenUndSaenger ? () => onOpenSaengerinnenUndSaenger!(stimmabgabeTarget!) : undefined}
        />
        <RecordRelation
          label={fieldLabel('antworten_zur_abstimmung', 'stueck')}
          name={stueckTarget ? (displayNameOf('stueckliste', stueckTarget.fields as Record<string, unknown>) || '—') : '—'}
          meta={[stueckTarget?.fields.komponist].filter(Boolean).join(' · ') || undefined}
          onClick={stueckTarget && onOpenStueckliste ? () => onOpenStueckliste!(stueckTarget!) : undefined}
        />
      </RecordSection>

      <RecordAttachments appId={APP_IDS.ANTWORTEN_ZUR_ABSTIMMUNG} recordId={record.record_id} readOnly={!perms.canWrite('antworten_zur_abstimmung')} />
    </>
  );
}

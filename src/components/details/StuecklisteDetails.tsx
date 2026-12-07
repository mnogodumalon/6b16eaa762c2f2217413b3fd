import type { Stueckliste, AntwortenZurAbstimmung } from '@/types/app';
import { APP_IDS } from '@/types/app';
import { extractRecordId } from '@/services/livingAppsService';
import {
  RecordSection, RecordField, RecordRelation, RecordAttachments,
} from '@/components/widgets/RecordView';
import { t, appLabel, fieldLabel } from '@/i18n';
import { SatelliteSection } from '@/components/SatelliteSection';
import { usePermissions } from '@/lib/permissions';
import { displayNameOf } from '@/lib/journey/rules';

export interface StuecklisteDetailsProps {
  /** Der Record — enriched oder roh; alle Felder werden hier gerendert. */
  record: Stueckliste;
  /** 1:N „Antworten zur Abstimmung" (stueck): VOLLE Liste — der Block filtert auf diesen Record. */
  antwortenZurAbstimmungList: AntwortenZurAbstimmung[];
  /** Zeilen-Klick → overlay.push auf das AntwortenZurAbstimmung-Detail (nie der Edit-Dialog). */
  onOpenAntwortenZurAbstimmung: (record: AntwortenZurAbstimmung) => void;
  /** Kontextuelles „+": öffnet den AntwortenZurAbstimmung-Dialog mit diesem Record vorgesetzt. */
  onAddAntwortenZurAbstimmung?: () => void;
}

export function StuecklisteDetails({
  record,
  antwortenZurAbstimmungList,
  onOpenAntwortenZurAbstimmung,
  onAddAntwortenZurAbstimmung,
}: StuecklisteDetailsProps) {
  // attachments are a write to this record — read-only without the platform right
  const perms = usePermissions();
  return (
    <>
      <RecordSection title={t('details')} cols={2}>
        <RecordField label={fieldLabel('stueckliste', 'titel')} value={record.fields.titel} format="text" />
        <RecordField label={fieldLabel('stueckliste', 'komponist')} value={record.fields.komponist} format="text" />
        <RecordField label={fieldLabel('stueckliste', 'epoche')} value={record.fields.epoche} format="pill" />
        <RecordField label={fieldLabel('stueckliste', 'schwierigkeit')} value={record.fields.schwierigkeit} format="pill" />
      </RecordSection>

      <SatelliteSection
        title={appLabel('antworten_zur_abstimmung')}
        items={antwortenZurAbstimmungList.filter(r => extractRecordId(r.fields.stueck) === record.record_id)}
        map={r => ({ name: displayNameOf('antworten_zur_abstimmung', r.fields as Record<string, unknown>) || appLabel('antworten_zur_abstimmung'), meta: undefined })}
        onOpen={onOpenAntwortenZurAbstimmung}
        onAdd={onAddAntwortenZurAbstimmung}
        getKey={r => r.record_id}
      />

      <RecordAttachments appId={APP_IDS.STUECKLISTE} recordId={record.record_id} readOnly={!perms.canWrite('stueckliste')} />
    </>
  );
}

import type { SaengerinnenUndSaenger, AntwortenZurAbstimmung } from '@/types/app';
import { APP_IDS } from '@/types/app';
import { extractRecordId } from '@/services/livingAppsService';
import {
  RecordSection, RecordField, RecordRelation, RecordAttachments,
} from '@/components/widgets/RecordView';
import { t, appLabel, fieldLabel } from '@/i18n';
import { SatelliteSection } from '@/components/SatelliteSection';
import { usePermissions } from '@/lib/permissions';
import { displayNameOf } from '@/lib/journey/rules';

export interface SaengerinnenUndSaengerDetailsProps {
  /** Der Record — enriched oder roh; alle Felder werden hier gerendert. */
  record: SaengerinnenUndSaenger;
  /** 1:N „Antworten zur Abstimmung" (stimmabgabe): VOLLE Liste — der Block filtert auf diesen Record. */
  antwortenZurAbstimmungList: AntwortenZurAbstimmung[];
  /** Zeilen-Klick → overlay.push auf das AntwortenZurAbstimmung-Detail (nie der Edit-Dialog). */
  onOpenAntwortenZurAbstimmung: (record: AntwortenZurAbstimmung) => void;
  /** Kontextuelles „+": öffnet den AntwortenZurAbstimmung-Dialog mit diesem Record vorgesetzt. */
  onAddAntwortenZurAbstimmung?: () => void;
}

export function SaengerinnenUndSaengerDetails({
  record,
  antwortenZurAbstimmungList,
  onOpenAntwortenZurAbstimmung,
  onAddAntwortenZurAbstimmung,
}: SaengerinnenUndSaengerDetailsProps) {
  // attachments are a write to this record — read-only without the platform right
  const perms = usePermissions();
  return (
    <>
      <RecordSection title={t('details')} cols={2}>
        <RecordField label={fieldLabel('saengerinnen_und_saenger', 'vorname')} value={record.fields.vorname} format="text" />
        <RecordField label={fieldLabel('saengerinnen_und_saenger', 'nachname')} value={record.fields.nachname} format="text" />
        <RecordField label={fieldLabel('saengerinnen_und_saenger', 'stimmlage')} value={record.fields.stimmlage} format="pill" />
      </RecordSection>

      <SatelliteSection
        title={appLabel('antworten_zur_abstimmung')}
        items={antwortenZurAbstimmungList.filter(r => extractRecordId(r.fields.stimmabgabe) === record.record_id)}
        map={r => ({ name: displayNameOf('antworten_zur_abstimmung', r.fields as Record<string, unknown>) || appLabel('antworten_zur_abstimmung'), meta: undefined })}
        onOpen={onOpenAntwortenZurAbstimmung}
        onAdd={onAddAntwortenZurAbstimmung}
        getKey={r => r.record_id}
      />

      <RecordAttachments appId={APP_IDS.SAENGERINNEN_UND_SAENGER} recordId={record.record_id} readOnly={!perms.canWrite('saengerinnen_und_saenger')} />
    </>
  );
}

/**
 * EntityCrud — pre-generated CRUD + overlay plumbing for the dashboard.
 * Compose it; NEVER re-roll dialog state, submit handlers, an overlay stack
 * or a RecordOverlayHost in the page — this file owns all of it.
 *
 * API at a glance:
 *   const data = useDashboardData();
 *   const crud = useEntityCrud(data, {
 *     // optional — the ONE semantic slot on the overlay: the record's next
 *     // workflow step. Return undefined for types without one.
 *     footer: (top) => top.type === 'stueckliste'
 *       ? { label: …, onClick: () => … }
 *       : undefined,
 *   });
 *
 *   `top.type` is the SAME camelCase key as `crud.<entity>` — one spelling
 *   per entity, everywhere in this API.
 *   …
 *   crud.stueckliste.openCreate({ …defaults })   // create dialog, prefilled — defaults are
 *                                       // shape-tolerant: bare lookup keys / record ids are fine
 *   crud.stueckliste.openEdit(record)            // edit dialog (recordId + defaults wired)
 *   crud.stueckliste.openDetail(record)          // record overlay — pass the RAW record,
 *                                       // enrichment is resolved inside
 *   crud.overlay                         // RecordOverlayStack<OverlayItem> for drills:
 *                                       // push / pop / replace / close
 *   crud.enriched.stueckliste              // the display-ready array for EVERY entity —
 *                                       // Enriched* where relations exist, the raw array
 *                                       // otherwise. Reuse these; never call enrich*()
 *                                       // in the page, and never guess which entity has
 *                                       // one: they all do.
 *   {crud.surfaces}                      // render ONCE at the end of the page JSX:
 *                                       // all entity dialogs + the overlay host
 *
 * Built in (do NOT re-implement): optimistic update + Rückgängig counter-write
 * on edit, fetchAll-on-error, edit-from-overlay, and per-entity overlay bodies
 * (RecordHeader + <{Entity}Details> with every relation reachable and the
 * contextual "+" prefilled; list-field back-references additionally get a
 * "choose existing" picker that links an EXISTING record — built in, do not
 * re-roll). Drag writes (onEventDrop/onCardMove) stay YOURS:
 * optimistic setter first, PATCH in background, undoToast with counter-write.
 *
 * Overlay content per entity (the host renders these — you never compose
 * Details blocks yourself):
 *   stueckliste: titel, komponist, epoche, schwierigkeit  ·  ← antworten_zur_abstimmung (list + contextual +)
 *   saengerinnen_und_saenger: vorname, nachname, stimmlage  ·  ← antworten_zur_abstimmung (list + contextual +)
 *   antworten_zur_abstimmung: stimmabgabe, stueck, antwort  ·  → saengerinnen_und_saenger · → stueckliste
 */
import { useState, useMemo, type ReactNode } from 'react';
import type { Stueckliste, SaengerinnenUndSaenger, AntwortenZurAbstimmung } from '@/types/app';
import { APP_IDS } from '@/types/app';
import { LivingAppsService, createRecordUrl } from '@/services/livingAppsService';
import { enrichAntwortenZurAbstimmung } from '@/lib/enrich';
import type { EnrichedAntwortenZurAbstimmung } from '@/types/enriched';
import { useDashboardData } from '@/hooks/useDashboardData';
import {
  useRecordOverlayStack, RecordOverlayHost, RecordHeader,
  type RecordOverlayStack,
} from '@/components/widgets/RecordView';
import { StuecklisteDialog, type StuecklisteDialogDefaults } from '@/components/dialogs/StuecklisteDialog';
import { StuecklisteDetails } from '@/components/details/StuecklisteDetails';
import { SaengerinnenUndSaengerDialog, type SaengerinnenUndSaengerDialogDefaults } from '@/components/dialogs/SaengerinnenUndSaengerDialog';
import { SaengerinnenUndSaengerDetails } from '@/components/details/SaengerinnenUndSaengerDetails';
import { AntwortenZurAbstimmungDialog, type AntwortenZurAbstimmungDialogDefaults } from '@/components/dialogs/AntwortenZurAbstimmungDialog';
import { AntwortenZurAbstimmungDetails } from '@/components/details/AntwortenZurAbstimmungDetails';
import { AI_PHOTO_SCAN, AI_PHOTO_LOCATION } from '@/config/ai-features';
import { t, appLabel } from '@/i18n';
import { undoToast } from '@/lib/polish';
import { usePermissions } from '@/lib/permissions';
import { toast } from 'sonner';
import { syncDoorsAfterWrite } from '@/lib/publicDoors';
import { displayNameOf } from '@/lib/journey/rules';

// The overlay union — one branch per entity, `record` typed the way the data
// flows: Enriched* where enrichment exists, the raw record type otherwise.
// The host resolves enrichment itself; pages pass raw records everywhere.
export type OverlayItem =
  | { type: 'stueckliste'; record: Stueckliste }
  | { type: 'saengerinnenUndSaenger'; record: SaengerinnenUndSaenger }
  | { type: 'antwortenZurAbstimmung'; record: EnrichedAntwortenZurAbstimmung };

/** The useDashboardData() return — pass it in, never re-fetch inside. */
export type EntityCrudData = ReturnType<typeof useDashboardData>;

export interface EntityCrudOptions {
  /** Per-type overlay footer — the record's next workflow step. */
  /** The action may return a sentence — the reason the step was NOT taken; the overlay shows it under the button. */
  footer?: (top: OverlayItem) => ReactNode | { label: ReactNode; onClick: () => void | string | Promise<void | string> } | undefined;
  placement?: 'side' | 'center';
  size?: 'sm' | 'md' | 'lg' | 'xl';
}

export interface EntityCrudApi<TRecord, TDefaults> {
  /** Open the create dialog, optionally prefilled (shape-tolerant defaults). */
  openCreate: (defaults?: TDefaults) => void;
  /** Open the edit dialog for a record (recordId + defaults are wired). */
  openEdit: (record: TRecord) => void;
  /** Open the record overlay (raw record is fine — enrichment resolved inside). */
  openDetail: (record: TRecord) => void;
  /** May the signed-in user create/change records of this list? (the
   *  platform's rights — show a „+ Neu“ only when true; openCreate/openEdit
   *  refuse with a notice otherwise). */
  canWrite: boolean;
}

export interface EntityCrud {
  /** The overlay stack for drills: push / pop / replace / close. */
  overlay: RecordOverlayStack<OverlayItem>;
  /** Render ONCE at the end of the page JSX — all dialogs + the overlay host. */
  surfaces: ReactNode;
  stueckliste: EntityCrudApi<Stueckliste, StuecklisteDialogDefaults>;
  saengerinnenUndSaenger: EntityCrudApi<SaengerinnenUndSaenger, SaengerinnenUndSaengerDialogDefaults>;
  antwortenZurAbstimmung: EntityCrudApi<AntwortenZurAbstimmung, AntwortenZurAbstimmungDialogDefaults>;
  /** The display-ready array per entity: Enriched* where an enrich function
   *  exists, the raw array otherwise. One key per entity so no page has to
   *  know which is which. Reuse these; never re-enrich in the page. */
  enriched: { stueckliste: Stueckliste[]; saengerinnenUndSaenger: SaengerinnenUndSaenger[]; antwortenZurAbstimmung: EnrichedAntwortenZurAbstimmung[] };
}

export function useEntityCrud(data: EntityCrudData, options?: EntityCrudOptions): EntityCrud {
  const overlay = useRecordOverlayStack<OverlayItem>();
  // the platform's rights of the signed-in user (lib/permissions.ts) — unknown = allowed
  const perms = usePermissions();
  const refuse = () => { toast.error(t('perm_denied_title'), { description: t('perm_denied_desc') }); };
  const [stuecklisteDialog, setStuecklisteDialog] = useState<{ defaults?: StuecklisteDialogDefaults; editing?: Stueckliste } | null>(null);
  const [saengerinnenUndSaengerDialog, setSaengerinnenUndSaengerDialog] = useState<{ defaults?: SaengerinnenUndSaengerDialogDefaults; editing?: SaengerinnenUndSaenger } | null>(null);
  const [antwortenZurAbstimmungDialog, setAntwortenZurAbstimmungDialog] = useState<{ defaults?: AntwortenZurAbstimmungDialogDefaults; editing?: AntwortenZurAbstimmung } | null>(null);
  const enrichedAntwortenZurAbstimmung = useMemo(() => enrichAntwortenZurAbstimmung(data.antwortenZurAbstimmung, { saengerinnenUndSaengerMap: data.saengerinnenUndSaengerMap, stuecklisteMap: data.stuecklisteMap }), [data.antwortenZurAbstimmung, data.saengerinnenUndSaengerMap, data.stuecklisteMap]);

  function detailStueckliste(record: Stueckliste, push = false) {
    const item: OverlayItem = { type: 'stueckliste', record };
    if (push) overlay.push(item); else overlay.replace(item);
  }

  async function submitStueckliste(fields: Stueckliste['fields']) {
    const editing = stuecklisteDialog?.editing;
    if (editing) {
      const prev = editing;
      data.setStueckliste(list => list.map(r => (r.record_id === editing.record_id ? { ...r, fields } : r)));
      try {
        await LivingAppsService.updateStuecklisteEntry(editing.record_id, fields);
      } catch (err) {
        data.fetchAll();
        throw err;
      }
      undoToast(`${appLabel('stueckliste')} — ${t('crud_updated')}`, async () => {
        data.setStueckliste(list => list.map(r => (r.record_id === prev.record_id ? prev : r)));
        try { await LivingAppsService.updateStuecklisteEntry(prev.record_id, prev.fields); } catch { data.fetchAll(); }
      });
      void syncDoorsAfterWrite('stueckliste', editing.record_id, fields as Record<string, unknown>);
    } else {
      const made = await LivingAppsService.createStuecklisteEntry(fields);
      undoToast(`${appLabel('stueckliste')} — ${t('crud_created')}`);
      // EF-51: a new parent record gets its pair of doors right away (the record's own link)
      const madeId = (made as { id?: string; record_id?: string } | undefined)?.id ?? (made as { record_id?: string } | undefined)?.record_id;
      if (madeId) void syncDoorsAfterWrite('stueckliste', madeId, fields as Record<string, unknown>).then(r => { if (!r.ok) toast.error(r.message ? `${t('door_failed')}: ${r.message}` : t('door_failed_later')); });
      data.fetchAll();
    }
  }

  function detailSaengerinnenUndSaenger(record: SaengerinnenUndSaenger, push = false) {
    const item: OverlayItem = { type: 'saengerinnenUndSaenger', record };
    if (push) overlay.push(item); else overlay.replace(item);
  }

  async function submitSaengerinnenUndSaenger(fields: SaengerinnenUndSaenger['fields']) {
    const editing = saengerinnenUndSaengerDialog?.editing;
    if (editing) {
      const prev = editing;
      data.setSaengerinnenUndSaenger(list => list.map(r => (r.record_id === editing.record_id ? { ...r, fields } : r)));
      try {
        await LivingAppsService.updateSaengerinnenUndSaengerEntry(editing.record_id, fields);
      } catch (err) {
        data.fetchAll();
        throw err;
      }
      undoToast(`${appLabel('saengerinnen_und_saenger')} — ${t('crud_updated')}`, async () => {
        data.setSaengerinnenUndSaenger(list => list.map(r => (r.record_id === prev.record_id ? prev : r)));
        try { await LivingAppsService.updateSaengerinnenUndSaengerEntry(prev.record_id, prev.fields); } catch { data.fetchAll(); }
      });
      void syncDoorsAfterWrite('saengerinnen_und_saenger', editing.record_id, fields as Record<string, unknown>);
    } else {
      const made = await LivingAppsService.createSaengerinnenUndSaengerEntry(fields);
      undoToast(`${appLabel('saengerinnen_und_saenger')} — ${t('crud_created')}`);
      // EF-51: a new parent record gets its pair of doors right away (the record's own link)
      const madeId = (made as { id?: string; record_id?: string } | undefined)?.id ?? (made as { record_id?: string } | undefined)?.record_id;
      if (madeId) void syncDoorsAfterWrite('saengerinnen_und_saenger', madeId, fields as Record<string, unknown>).then(r => { if (!r.ok) toast.error(r.message ? `${t('door_failed')}: ${r.message}` : t('door_failed_later')); });
      data.fetchAll();
    }
  }

  function detailAntwortenZurAbstimmung(record: AntwortenZurAbstimmung, push = false) {
    const rec = enrichedAntwortenZurAbstimmung.find(r => r.record_id === record.record_id);
    if (!rec) return;
    const item: OverlayItem = { type: 'antwortenZurAbstimmung', record: rec };
    if (push) overlay.push(item); else overlay.replace(item);
  }

  async function submitAntwortenZurAbstimmung(fields: AntwortenZurAbstimmung['fields']) {
    const editing = antwortenZurAbstimmungDialog?.editing;
    if (editing) {
      const prev = editing;
      data.setAntwortenZurAbstimmung(list => list.map(r => (r.record_id === editing.record_id ? { ...r, fields } : r)));
      try {
        await LivingAppsService.updateAntwortenZurAbstimmungEntry(editing.record_id, fields);
      } catch (err) {
        data.fetchAll();
        throw err;
      }
      undoToast(`${appLabel('antworten_zur_abstimmung')} — ${t('crud_updated')}`, async () => {
        data.setAntwortenZurAbstimmung(list => list.map(r => (r.record_id === prev.record_id ? prev : r)));
        try { await LivingAppsService.updateAntwortenZurAbstimmungEntry(prev.record_id, prev.fields); } catch { data.fetchAll(); }
      });
      void syncDoorsAfterWrite('antworten_zur_abstimmung', editing.record_id, fields as Record<string, unknown>);
    } else {
      const made = await LivingAppsService.createAntwortenZurAbstimmungEntry(fields);
      undoToast(`${appLabel('antworten_zur_abstimmung')} — ${t('crud_created')}`);
      // EF-51: a new parent record gets its pair of doors right away (the record's own link)
      const madeId = (made as { id?: string; record_id?: string } | undefined)?.id ?? (made as { record_id?: string } | undefined)?.record_id;
      if (madeId) void syncDoorsAfterWrite('antworten_zur_abstimmung', madeId, fields as Record<string, unknown>).then(r => { if (!r.ok) toast.error(r.message ? `${t('door_failed')}: ${r.message}` : t('door_failed_later')); });
      data.fetchAll();
    }
  }

  const surfaces = (
    <>
      <StuecklisteDialog
        open={stuecklisteDialog !== null}
        onClose={() => setStuecklisteDialog(null)}
        onSubmit={submitStueckliste}
        defaultValues={stuecklisteDialog?.defaults}
        recordId={stuecklisteDialog?.editing?.record_id}
        enablePhotoScan={AI_PHOTO_SCAN['Stueckliste']}
        enablePhotoLocation={AI_PHOTO_LOCATION['Stueckliste']}
      />
      <SaengerinnenUndSaengerDialog
        open={saengerinnenUndSaengerDialog !== null}
        onClose={() => setSaengerinnenUndSaengerDialog(null)}
        onSubmit={submitSaengerinnenUndSaenger}
        defaultValues={saengerinnenUndSaengerDialog?.defaults}
        recordId={saengerinnenUndSaengerDialog?.editing?.record_id}
        enablePhotoScan={AI_PHOTO_SCAN['SaengerinnenUndSaenger']}
        enablePhotoLocation={AI_PHOTO_LOCATION['SaengerinnenUndSaenger']}
      />
      <AntwortenZurAbstimmungDialog
        open={antwortenZurAbstimmungDialog !== null}
        onClose={() => setAntwortenZurAbstimmungDialog(null)}
        onSubmit={submitAntwortenZurAbstimmung}
        defaultValues={antwortenZurAbstimmungDialog?.defaults}
        recordId={antwortenZurAbstimmungDialog?.editing?.record_id}
        saengerinnenUndSaengerList={data.saengerinnenUndSaenger}
        stuecklisteList={data.stueckliste}
        enablePhotoScan={AI_PHOTO_SCAN['AntwortenZurAbstimmung']}
        enablePhotoLocation={AI_PHOTO_LOCATION['AntwortenZurAbstimmung']}
      />
      <RecordOverlayHost
        overlay={overlay}
        placement={options?.placement}
        size={options?.size}
        footer={options?.footer}
        render={(top) => {
          if (top.type === 'stueckliste') {
            return (
              <>
                <RecordHeader title={displayNameOf('stueckliste', top.record.fields as Record<string, unknown>) || appLabel('stueckliste')} subtitle={undefined} />
                <StuecklisteDetails
                  record={top.record}
                  antwortenZurAbstimmungList={data.antwortenZurAbstimmung}
                  onOpenAntwortenZurAbstimmung={(r) => detailAntwortenZurAbstimmung(r, true)}
                  onAddAntwortenZurAbstimmung={perms.canWrite('antworten_zur_abstimmung') ? () => setAntwortenZurAbstimmungDialog({ defaults: { stueck: createRecordUrl(APP_IDS.STUECKLISTE, top.record.record_id) } }) : undefined}
                />
              </>
            );
          }
          if (top.type === 'saengerinnenUndSaenger') {
            return (
              <>
                <RecordHeader title={displayNameOf('saengerinnen_und_saenger', top.record.fields as Record<string, unknown>) || appLabel('saengerinnen_und_saenger')} subtitle={undefined} />
                <SaengerinnenUndSaengerDetails
                  record={top.record}
                  antwortenZurAbstimmungList={data.antwortenZurAbstimmung}
                  onOpenAntwortenZurAbstimmung={(r) => detailAntwortenZurAbstimmung(r, true)}
                  onAddAntwortenZurAbstimmung={perms.canWrite('antworten_zur_abstimmung') ? () => setAntwortenZurAbstimmungDialog({ defaults: { stimmabgabe: createRecordUrl(APP_IDS.SAENGERINNEN_UND_SAENGER, top.record.record_id) } }) : undefined}
                />
              </>
            );
          }
          if (top.type === 'antwortenZurAbstimmung') {
            return (
              <>
                <RecordHeader title={displayNameOf('antworten_zur_abstimmung', top.record.fields as Record<string, unknown>) || appLabel('antworten_zur_abstimmung')} subtitle={undefined} />
                <AntwortenZurAbstimmungDetails
                  record={top.record}
                  saengerinnenUndSaengerList={data.saengerinnenUndSaenger}
                  onOpenSaengerinnenUndSaenger={(r) => detailSaengerinnenUndSaenger(r, true)}
                  stuecklisteList={data.stueckliste}
                  onOpenStueckliste={(r) => detailStueckliste(r, true)}
                />
              </>
            );
          }
          return null;
        }}
        canEdit={(top) => {
          if (top.type === 'stueckliste') return perms.canWrite('stueckliste');
          if (top.type === 'saengerinnenUndSaenger') return perms.canWrite('saengerinnen_und_saenger');
          if (top.type === 'antwortenZurAbstimmung') return perms.canWrite('antworten_zur_abstimmung');
          return true;
        }}
        onEdit={(top) => {
          overlay.close();
          if (top.type === 'stueckliste') setStuecklisteDialog({ editing: top.record, defaults: top.record.fields });
          if (top.type === 'saengerinnenUndSaenger') setSaengerinnenUndSaengerDialog({ editing: top.record, defaults: top.record.fields });
          if (top.type === 'antwortenZurAbstimmung') setAntwortenZurAbstimmungDialog({ editing: top.record, defaults: top.record.fields });
        }}
      />
    </>
  );

  return {
    overlay,
    surfaces,
    stueckliste: {
      openCreate: (defaults?: StuecklisteDialogDefaults) => (perms.canWrite('stueckliste') ? setStuecklisteDialog({ defaults }) : refuse()),
      openEdit: (record: Stueckliste) => (perms.canWrite('stueckliste') ? setStuecklisteDialog({ editing: record, defaults: record.fields }) : refuse()),
      openDetail: (record: Stueckliste) => detailStueckliste(record, false),
      canWrite: perms.canWrite('stueckliste'),
    },
    saengerinnenUndSaenger: {
      openCreate: (defaults?: SaengerinnenUndSaengerDialogDefaults) => (perms.canWrite('saengerinnen_und_saenger') ? setSaengerinnenUndSaengerDialog({ defaults }) : refuse()),
      openEdit: (record: SaengerinnenUndSaenger) => (perms.canWrite('saengerinnen_und_saenger') ? setSaengerinnenUndSaengerDialog({ editing: record, defaults: record.fields }) : refuse()),
      openDetail: (record: SaengerinnenUndSaenger) => detailSaengerinnenUndSaenger(record, false),
      canWrite: perms.canWrite('saengerinnen_und_saenger'),
    },
    antwortenZurAbstimmung: {
      openCreate: (defaults?: AntwortenZurAbstimmungDialogDefaults) => (perms.canWrite('antworten_zur_abstimmung') ? setAntwortenZurAbstimmungDialog({ defaults }) : refuse()),
      openEdit: (record: AntwortenZurAbstimmung) => (perms.canWrite('antworten_zur_abstimmung') ? setAntwortenZurAbstimmungDialog({ editing: record, defaults: record.fields }) : refuse()),
      openDetail: (record: AntwortenZurAbstimmung) => detailAntwortenZurAbstimmung(record, false),
      canWrite: perms.canWrite('antworten_zur_abstimmung'),
    },
    enriched: { stueckliste: data.stueckliste, saengerinnenUndSaenger: data.saengerinnenUndSaenger, antwortenZurAbstimmung: enrichedAntwortenZurAbstimmung },
  };
}

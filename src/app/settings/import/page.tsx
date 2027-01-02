'use client';

// Old records from one Excel file. It is read in this browser, the page shows what would come in and what is wrong, and only then it is saved.
import { useState } from 'react';
import { Empty, Heading } from '@/components/ui/Layout';
import Page from '@/components/ui/Page';
import { errMsg, toast } from '@/lib/actions';
import { excel } from '@/lib/files';
import { IMPORT_PARTS, type Checked } from '@/lib/import';
import { saveImport, undoImport } from '@/lib/saves-credit';
import { today } from '@/lib/saves';
import { getApp, useApp } from '@/lib/store';

const MOST_WRONGS = 30;
type Read = { name: string; result: Checked } | { name: string; why: 'notExcel' | 'tooBig' | 'formula' | 'noSheets' };

/** Reads the file and checks every row against what this mill already has. */
async function read(file: File): Promise<Read> {
  const { name } = file, [{ readXlsx, BadFile }, { checkImport }] = await Promise.all([import('@/lib/xlsx-read'), import('@/lib/import')]);
  try {
    const { V, data, t } = getApp(), result = checkImport(readXlsx(new Uint8Array(await file.arrayBuffer())), { data, mill: V.mill.id, stock: V.snap.stock, today: today(), t });
    return result.sheets ? { name, result } : { name, why: 'noSheets' };
  } catch (e) { return { name, why: e instanceof BadFile ? e.why : 'notExcel' }; }
}

export default function ImportPage() {
  const { data, t, f } = useApp(), [got, setGot] = useState<Read | null>(null), [busy, setBusy] = useState(false);
  const pick = async (file?: File) => { if (!file) return; setBusy(true); setGot(await read(file)); setBusy(false); };
  const save = async (name: string, result: Checked) => {
    setBusy(true);
    try { await saveImport(name, result); setGot(null); toast(t('impDone')); } catch (e) { toast(errMsg(e)); }
    setBusy(false);
  };
  const before = data.imports.filter((x) => !x.deleted_at).sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
  return (
    <Page name="import">
      <ol className="steps">{t('impHow').map((step) => <li key={step}>{step}</li>)}</ol>
      <div className="btns">
        <button className="pill o" data-sample onClick={() => excel((x) => x.downloadImportSample())}>{t('impSample')}</button>
        <label className="pill k" style={{ cursor: 'pointer' }}>{busy ? t('impReading') : t('impPick')}<input type="file" data-importfile accept=".xlsx" hidden disabled={busy} onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ''; }} /></label>
      </div>
      <p className="e-note">{t('impCheck')}</p>
      {got && 'why' in got && <p className="ferr" role="alert" style={{ marginTop: 16 }}>{got.name}: {t('impErr')[got.why]}</p>}
      {got && 'result' in got && <Found key={got.name} {...got} busy={busy} onSave={() => save(got.name, got.result)} />}
      <Heading>{t('impBefore')}</Heading>
      {before.map((x) => (
        <div key={x.id} className="row" data-import={x.id}>
          <div className="main">
            <div className="t words" style={{ fontSize: 16 }}>{x.name}</div>
            <div className="s">{f.when(x.created_at)}{IMPORT_PARTS.filter((p) => x.counts[p]).map((p) => <span key={p}>· {x.counts[p]} {t('impParts')[p].toLowerCase()}</span>)}</div>
          </div>
          <button className="swap" data-undoimport={x.id} onClick={() => undoImport(x.id)}>{t('impUndo')}</button>
        </div>
      ))}
      {!before.length && <Empty>{t('impNone')}</Empty>}
    </Page>
  );
}

/** What is in the file: how many rows are new, and the ones to put right first. Nothing is saved while something is wrong. */
function Found({ name, result: { fresh, known, problems }, busy, onSave }: { name: string; result: Checked; busy: boolean; onSave: () => void }) {
  const { t } = useApp(), parts = t('impParts'), total = Object.values(fresh).reduce((a, n) => a + n, 0);
  return (
    <>
      <Heading>{t('impFound')}</Heading>
      <p className="lab" style={{ paddingTop: 10 }}>{name}</p>
      <div className="lines" data-found>{IMPORT_PARTS.filter((p) => fresh[p] || known[p]).map((p) => <div key={p}><span>{parts[p]}{known[p] > 0 && <small>{t('impKnown')(known[p])}</small>}</span><b>{t('impNew')(fresh[p])}</b></div>)}</div>
      {problems.length > 0 ? (
        <>
          <Heading>{t('impWrong')}</Heading>
          <p className="lab" style={{ paddingTop: 10 }}>{t('impWrongS')}</p>
          <div className="wrongs" data-wrongs>{problems.slice(0, MOST_WRONGS).map((p, i) => <div key={i}><b>{p.row ? t('impRowNo')(parts[p.part], p.row) : parts[p.part]}</b><span>{p.text}</span></div>)}</div>
          {problems.length > MOST_WRONGS && <Empty pad={10}>{t('andMore')(problems.length - MOST_WRONGS)}</Empty>}
        </>
      ) : total ? <button className="pill k" data-saveimport disabled={busy} style={{ marginTop: 16 }} onClick={onSave}>{t(busy ? 'impSaving' : 'impSave')}</button> : <Empty>{t('impNothing')}</Empty>}
    </>
  );
}

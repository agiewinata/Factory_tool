'use client';

// One quality sheet: what was measured next to the official limits. It prints on one page, and goes to a buyer as text.
import type { Grade, SheetRow } from '@/lib/model';
import { set, useApp } from '@/lib/store';
import { measured, sheetText } from '@/lib/work-texts';
import { SendText } from '../shared/Receipts';
import Icon from '../ui/Icon';
import { Heading } from '../ui/Layout';
import Page from '../ui/Page';
import PrintButton, { PrintHead } from '../ui/Print';
import { HideButton, Waiting } from '../ui/Row';

const COLOR = { premium: 'pos', medium: '', none: 'wrn' } as const;
export const GradePill = ({ grade }: { grade: Grade | null }) => <span className={COLOR[grade ?? 'none']}>{useApp().t('grades')[grade ?? 'none']}</span>;

export default function SheetPage({ sheet }: { sheet: SheetRow }) {
  const app = useApp(), { V, data, t, f } = app;
  const photo = (data.files ?? []).find((x) => x.sheet_id === sheet.id && !x.deleted_at), name = sheet.code ?? t('qTitle');
  const open = () => set({ photo: { id: sheet.id, path: photo ? `files/${photo.id}` : '', waiting: sheet._photo, title: `${t('qPhoto')} · ${name}`, by: V.who(sheet.created_by) } });
  const limit = (c: SheetRow['checks'][number], v: number) => t(c.key === 'polish_pct' ? 'qAtLeast' : 'qAtMost')(measured(app, c.key, v)[1]);
  return (
    <Page name="quality" title={name} sub={<>{t('qRice')(f.kilos(sheet.riceKg))} · {f.when(sheet.created_at)}<Waiting r={sheet} /></>}>
      <PrintHead title={t('qTitle')} no={sheet.code} />
      <p className="verdict thin" data-grade={sheet.grade ?? 'none'} style={{ fontSize: 'clamp(30px,8vw,44px)', margin: '14px 0 6px' }}><GradePill grade={sheet.grade} /></p>
      {sheet.missing.length > 0 && <p className="lab">{t('qPartly')}</p>}
      <div className="scroll books" style={{ marginTop: 14 }}>
        <table className="sheetbl">
          <thead><tr><th>{t('quality')}</th><th>{t('qValue')}</th><th>{t('gradesShort').premium}</th><th>{t('gradesShort').medium}</th></tr></thead>
          <tbody>{sheet.checks.map((c) => (
            <tr key={c.key}>
              <td>{measured(app, c.key, 0)[0]}</td>
              <td className={c.value == null ? 'lab' : c.fits === 'premium' ? 'pos' : c.fits ? '' : 'wrn'}>{c.value == null ? t('qNotMeasured') : measured(app, c.key, c.value)[1]}</td>
              <td className={c.fits === 'premium' ? '' : 'lab'}>{limit(c, c.premium)}</td><td className="lab">{limit(c, c.medium)}</td>
            </tr>
          ))}</tbody>
        </table>
      </div>
      <div className="lines">
        <div><span>{t('qMade')}</span><b>{f.kilos(sheet.riceKg)}</b></div>
        <div><span>{t('qChecked')}</span><b>{V.who(sheet.created_by)}</b></div>
        {sheet.note && <div><span>{t('note')}</span><b style={{ flex: '0 1 auto' }}>{sheet.note}</b></div>}
      </div>
      <p className="e-note">{t('qHow')}</p>
      <div className="btns noprint">
        <PrintButton label={t('qPrint')} /><SendText text={sheetText(app, sheet)} label={t('qSend')} />
        {(photo || sheet._photo) && <button className="pill o" data-photoid={sheet.id} onClick={open}><Icon name="camera" />{t('qPhoto')}</button>}
      </div>
      {sheet.soldKg > 0 && V.money && <><Heading>{t('hSales')}</Heading><p className="lab" style={{ paddingTop: 12 }}>{t('qSold')(f.kilos(sheet.soldKg), sheet.buyers)}</p></>}
      {V.canSee('hide') && !sheet._pending && !sheet.soldKg && <div className="noprint" style={{ marginTop: 14 }}><HideButton table="quality_sheets" id={sheet.id} /></div>}
    </Page>
  );
}

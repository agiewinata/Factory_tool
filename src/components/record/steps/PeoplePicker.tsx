'use client';

// Who it is from or for: tap a name, or type one. A new name can get a phone number, for the receipt on WhatsApp.
import { peopleFor, typeName, type Flow, type StepProps } from '@/lib/flow';
import { useApp, type App } from '@/lib/store';
import Icon from '../../ui/Icon';
import Choice from '../Choice';

const MOST = 8;
/** The names to pick from: the ones that fit what was typed, or else the ones seen last. */
function shownNames(app: App, flow: Flow, search: string) {
  const { data } = app, people = peopleFor(app, flow.kind);
  if (search) return people.filter((p) => p.name.toLowerCase().includes(search)).slice(0, MOST);
  const seen = new Map<string, string>(), rows = flow.kind === 'sell' ? data.sales.map((r) => [r.buyer_id, r.created_at]) : data.buys.map((r) => [r.farmer_id, r.created_at]);
  for (const [id, at] of rows) if (at > (seen.get(id) ?? '')) seen.set(id, at);
  return [...people].sort((a, b) => ((seen.get(a.id) ?? a.created_at) < (seen.get(b.id) ?? b.created_at) ? 1 : -1)).slice(0, MOST);
}

/** `goOn`: a tap on a name goes to the next step. */
export default function PeoplePicker({ flow, change, goOn = false }: Omit<StepProps, 's'> & { goOn?: boolean }) {
  const app = useApp(), { t } = app;
  const typed = flow.whoName.trim(), search = flow.who ? '' : typed.toLowerCase();
  const isNew = !!search && !peopleFor(app, flow.kind).some((p) => p.name.toLowerCase() === search);
  const on = goOn ? { step: 2 } : {};
  return (
    <>
      <label className="search"><Icon name="search" /><input data-who-input aria-label={t('typeName')} placeholder={t('typeName')} value={flow.whoName} onChange={(e) => change(typeName(app, flow, e.target.value))} autoComplete="off" maxLength={80} /></label>
      <div className="choices">
        {isNew && <Choice title={t('newName')(typed)} sub={t('newPerson')} picked={!flow.who} data={{ 'data-fwnew': '' }} onPick={() => change({ who: null })} />}
        {shownNames(app, flow, search).map((p) => (
          <Choice key={p.id} title={p.name} sub={p.village} picked={flow.who === p.id} data={{ 'data-fw': p.id }} onPick={() => change({ who: p.id, whoName: p.name, ...on })} />
        ))}
        {flow.kind === 'mill' && <Choice title={t('mixed')} picked={!flow.who && !typed} data={{ 'data-fw': '' }} onPick={() => change({ who: null, whoName: '', ...on })} />}
      </div>
      {isNew && flow.kind !== 'mill' && (
        <label className="fld">
          <span>{t('phoneL')} <i>({t('optional')})</i></span>
          <input data-phone value={flow.phone} onChange={(e) => change({ phone: e.target.value })} inputMode="tel" autoComplete="off" maxLength={20} />
          <small>{t('phoneHint')}</small>
        </label>
      )}
    </>
  );
}

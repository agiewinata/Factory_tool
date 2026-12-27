'use client';

// Who a record is from or for. A new person can get a phone number, for the receipt on WhatsApp.
import { onward, peopleFor, type Flow, type StepProps } from '@/lib/flow';
import { useApp, type App } from '@/lib/store';
import Choice from '../Choice';
import NamePicker from '../NamePicker';

const MOST = 8;
/** The people seen last, and first of all the one who is picked. */
function seenLast(app: App, flow: Flow) {
  const { data } = app, people = peopleFor(app, flow.kind);
  const seen = new Map<string, string>(), rows = flow.kind === 'sell' ? data.sales.map((r) => [r.buyer_id, r.created_at]) : data.buys.map((r) => [r.farmer_id, r.created_at]);
  for (const [id, at] of rows) if (at > (seen.get(id) ?? '')) seen.set(id, at);
  const rank = (p: { id: string; created_at: string }) => (p.id === flow.who ? '~' : seen.get(p.id) ?? p.created_at); // '~' comes after every date
  return [...people].sort((a, b) => (rank(a) < rank(b) ? 1 : -1)).slice(0, MOST);
}

/** `goOn`: a tap on a name goes to the next step. */
export default function PeoplePicker({ flow, change, goOn = false }: Omit<StepProps, 's'> & { goOn?: boolean }) {
  const app = useApp(), { t } = app;
  const on = goOn ? onward(flow) : {};
  return (
    <>
      <NamePicker
        people={peopleFor(app, flow.kind)} usual={seenLast(app, flow)} value={{ id: flow.who, name: flow.whoName, fresh: flow.fresh }}
        onChange={({ id, name, fresh }, sure) => {
          change({ who: id, whoName: name, fresh, ...(sure ? on : {}) });
          if (sure) (document.activeElement as HTMLElement | null)?.blur(); // the next Enter is for the button
        }}
      >
        {flow.kind === 'mill' && <Choice title={t('mixed')} picked={!flow.who && !flow.whoName.trim()} data={{ 'data-fw': '' }} onPick={() => change({ who: null, whoName: '', fresh: false, ...on })} />}
      </NamePicker>
      {flow.fresh && (
        <label className="fld">
          <span>{t('phoneL')} <i>({t('optional')})</i></span>
          <input data-phone value={flow.phone} onChange={(e) => change({ phone: e.target.value })} inputMode="tel" autoComplete="off" maxLength={20} />
          <small>{t('phoneHint')}</small>
        </label>
      )}
    </>
  );
}

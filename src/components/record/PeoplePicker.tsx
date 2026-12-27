'use client';

// Who it is from or for: type a name, tap one we know, or add a new one with a phone number.
import { useApp } from '@/lib/store';
import { peopleFor, typeName, type StepProps } from '@/lib/flow';

export default function PeoplePicker({ flow, change }: Omit<StepProps, 's'>) {
  const app = useApp();
  const { t } = app;
  const people = peopleFor(app, flow.kind);
  const typed = flow.whoName.trim(), search = typed.toLowerCase();
  const shown = people.filter((p) => !search || p.name.toLowerCase().includes(search)).slice(0, 6);
  const isNew = !!search && !people.some((p) => p.name.toLowerCase() === search);
  return (
    <>
      <label className="fld"><span>{t('typeName')}</span><input data-who-input value={flow.whoName} onChange={(e) => change(typeName(app, flow, e.target.value))} autoComplete="off" maxLength={80} /></label>
      <div style={{ margin: '4px 0 14px' }}>
        {flow.kind === 'mill' && (
          <button className="choice" data-fw="" aria-pressed={!flow.who && !flow.whoName} onClick={() => change({ who: null, whoName: '' })}>
            <span className="rad" /><span style={{ flex: 1 }}>{t('mixed')}</span>
          </button>
        )}
        {shown.map((p) => (
          <button key={p.id} className="choice" data-fw={p.id} aria-pressed={flow.who === p.id} onClick={() => change({ who: p.id, whoName: p.name })}>
            <span className="rad" /><span style={{ flex: 1 }}>{p.name}{p.village && <small>{p.village}</small>}</span>
          </button>
        ))}
        {isNew && (
          <button className="choice" data-fwnew aria-pressed={!flow.who} onClick={() => change({ who: null })}>
            <span className="rad" /><span style={{ flex: 1 }}>{typed}<small>{t('newPerson')}</small></span>
          </button>
        )}
      </div>
      {isNew && flow.kind !== 'mill' && (
        <label className="fld sm">
          <span>{t('phoneL')} <i>({t('optional')})</i></span>
          <input data-phone value={flow.phone} onChange={(e) => change({ phone: e.target.value })} inputMode="tel" autoComplete="off" maxLength={20} />
          <small className="lab" style={{ display: 'block', marginTop: 4 }}>{t('phoneHint')}</small>
        </label>
      )}
    </>
  );
}

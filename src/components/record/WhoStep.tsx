'use client';

// Step 1: which mill, the truck the paddy came with (a purchase), who, and what is sold (a sale).
import { useApp } from '@/lib/store';
import { pickTruck, type StepProps } from '@/lib/flow';
import type { Id } from '@/lib/types';
import { Tabs } from '../ui/Layout';
import MillChoice from './MillChoice';
import PeoplePicker from './PeoplePicker';

export default function WhoStep({ flow, change, pickMill }: StepProps & { pickMill: (id: Id) => void }) {
  const { t } = useApp();
  const selling = flow.kind === 'sell';
  return (
    <>
      <MillChoice flow={flow} pickMill={pickMill} />
      {flow.kind === 'buy' && !flow.wrong && <WaitingTrucks flow={flow} change={change} />}
      <h2>{selling ? t('toWho') : t('who')}</h2>
      <PeoplePicker flow={flow} change={change} />
      {selling && (
        <>
          <h2>{t('whatItem')}</h2>
          <Tabs attr="fitem" items={(['rice', 'broken', 'bran', 'husk'] as const).map((i) => [i, t('items')[i]] as const)} value={flow.item} onPick={(item) => change({ item })} style={{ margin: '6px 0 18px' }} />
        </>
      )}
    </>
  );
}

/** The trucks waiting at this mill's gate, so the purchase takes one out of the queue. */
function WaitingTrucks({ flow, change }: Omit<StepProps, 's'>) {
  const app = useApp();
  const { V, data, t, isId } = app;
  const trucks = V.gate.filter((v) => v.mill_id === flow.mill && !v._pending);
  if (!trucks.length) return null;
  return (
    <>
      <h2>{t('fromTruck')}</h2>
      <div style={{ margin: '8px 0 18px' }}>
        {trucks.map((v) => (
          <button key={v.id} className="choice" data-fgate={v.id} aria-pressed={flow.gate === v.id} onClick={() => change(pickTruck(app, flow, v.id))}>
            <span className="rad" />
            <span style={{ flex: 1 }}>{v.plate}<small>{data.farmers.find((x) => x.id === v.farmer_id)?.name || ''} · {v.waitMin} {isId ? 'menit' : 'min'}</small></span>
          </button>
        ))}
      </div>
    </>
  );
}

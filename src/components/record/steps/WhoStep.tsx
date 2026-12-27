'use client';

// Step 1: which mill, the truck the paddy came with (a purchase), what is sold (a sale), and who it is.
// A tap on a name goes straight on to the next step.
import { pickTruck, type StepProps } from '@/lib/flow';
import { useApp } from '@/lib/store';
import type { Id } from '@/lib/types';
import { Tabs } from '../../ui/Layout';
import Choice from '../Choice';
import MillChoice from './MillChoice';
import PeoplePicker from './PeoplePicker';

const ITEMS = ['rice', 'broken', 'bran', 'husk'] as const;

export default function WhoStep({ flow, change, pickMill }: StepProps & { pickMill: (id: Id) => void }) {
  const { t } = useApp();
  const selling = flow.kind === 'sell';
  return (
    <>
      <MillChoice flow={flow} pickMill={pickMill} />
      {selling && <><h2>{t('whatItem')}</h2><Tabs attr="fitem" items={ITEMS.map((i) => [i, t('items')[i]] as const)} value={flow.item as (typeof ITEMS)[number]} onPick={(item) => change({ item })} /></>}
      {flow.kind === 'buy' && <WaitingTrucks flow={flow} change={change} />}
      <h2>{selling ? t('toWho') : t('who')}</h2>
      <PeoplePicker flow={flow} change={change} goOn />
    </>
  );
}

/** The trucks waiting at this mill's gate, so the purchase takes one out of the queue. */
function WaitingTrucks({ flow, change }: Omit<StepProps, 's'>) {
  const app = useApp();
  const { V, data, t, f } = app;
  const trucks = V.gate.filter((v) => v.mill_id === flow.mill);
  if (!trucks.length) return null;
  const about = (farmer: Id | null, minutes: number) => [data.farmers.find((x) => x.id === farmer)?.name, f.waited(minutes)].filter(Boolean).join(', ');
  return (
    <>
      <h2>{t('fromTruck')}</h2>
      <div className="choices">
        {trucks.map((v) => <Choice key={v.id} title={v.plate} sub={about(v.farmer_id, v.waitMin)} picked={flow.gate === v.id} data={{ 'data-fgate': v.id }} onPick={() => change(pickTruck(app, flow, v.id))} />)}
      </div>
    </>
  );
}

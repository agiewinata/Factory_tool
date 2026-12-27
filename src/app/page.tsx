'use client';

// The first page: today. What needs doing comes first, and a part with nothing in it does not show.
import FirstSteps from '@/components/home/FirstSteps';
import QuickButtons from '@/components/home/QuickButtons';
import { OwedRows, ProfitLead, TodaysRecords } from '@/components/home/Today';
import MillCards from '@/components/phone/MillCards';
import MillTable from '@/components/shared/MillTable';
import { NeedsShort } from '@/components/shared/Needs';
import { ReportButton } from '@/components/shared/Receipts';
import Trucks from '@/components/shared/Trucks';
import Weather from '@/components/shared/Weather';
import Icon from '@/components/ui/Icon';
import LangSwitch from '@/components/ui/Lang';
import { Section } from '@/components/ui/Layout';
import Page from '@/components/ui/Page';
import PendingBar from '@/components/ui/PendingBar';
import { PREVIEW } from '@/lib/api';
import { useApp } from '@/lib/store';

export default function HomePage() {
  const { S, V, t, f } = useApp();
  const phone = S.mode === 'phone', several = V.snaps.length > 1, atGate = !V.money && V.canSee('buy');
  return (
    <>
      {phone && <div className="bar"><div className="brand"><Icon name="mill" /><span>{V.company}</span></div><LangSwitch /></div>}
      <Page name="home" title={t('today')} sub={f.dateFull(V.day)}>
        {PREVIEW && <p className="note">{t('previewNote')}</p>}
        <PendingBar />
        <FirstSteps />
        <QuickButtons />
        <ProfitLead />
        {several && (phone ? <MillCards /> : <Section title={t('mills')}><MillTable /></Section>)}
        <NeedsShort />
        <Trucks always={atGate} />
        <OwedRows />
        <TodaysRecords />
        <Weather />
        {V.canSee('report') && <div className="sec btns"><ReportButton /></div>}
      </Page>
    </>
  );
}

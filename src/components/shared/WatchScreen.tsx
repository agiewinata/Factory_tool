'use client';

// Oversight: approvals, cash counts, warning signs and who changed what. Each tab only shows to the roles that may see it.
import { set, useApp } from '@/lib/store';
import type { WatchTab } from '@/lib/view';
import { SharedScreen, Tabs } from '../ui/Layout';
import Approvals from './Approvals';
import CashCounts from './CashCounts';
import ChangeLog from './ChangeLog';
import WarningSigns from './WarningSigns';

const BODY = { ok: Approvals, cash: CashCounts, sig: WarningSigns, log: ChangeLog };

export default function WatchScreen() {
  const { S, V, t } = useApp();
  // The tab picked last time, or the first one this person may see.
  const tab = V.watch.includes(S.watch) ? S.watch : V.watch[0];
  const Body = tab && BODY[tab];
  return (
    <SharedScreen title={t('watchT')} sub={t('watchS')}>
      {!Body && <p className="lab">{t('noPermission')}</p>}
      {V.watch.length > 1 && (
        <Tabs
          className="seg segx" attr="watch" style={{ margin: '16px 0 6px' }} value={tab} onPick={(k) => set({ watch: k })}
          items={V.watch.map((k) => [k, <TabLabel key={k} tab={k} />] as const)}
        />
      )}
      {Body && <div className="wbody" key={tab}><Body /></div>}
    </SharedScreen>
  );
}

/** The name of a tab, with how many things wait there. */
function TabLabel({ tab }: { tab: WatchTab }) {
  const { S, V, t } = useApp();
  const n = tab === 'ok' ? V.ok.count : tab === 'sig' ? V.sig.filter((g) => !S.dismissed.has(g.id)).length : 0;
  return <>{t('watchTabs')[tab]}{n > 0 && <span className="nb">{n}</span>}</>;
}

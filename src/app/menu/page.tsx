'use client';

// "More" on the phone: the way to every page that is not in the menu at the bottom. (A computer has them all on the left.)
import { ReportButton } from '@/components/shared/Receipts';
import { Heading } from '@/components/ui/Layout';
import Page from '@/components/ui/Page';
import { PageRow } from '@/components/ui/PageLink';
import { PendingBar } from '@/components/ui/Row';
import { GROUPS, mayOpen, type PageName } from '@/lib/pages';
import { useApp } from '@/lib/store';

const LAST: PageName[] = ['history', 'settings'];

export default function MenuPage() {
  const { S, V, t } = useApp();
  const rows = (pages: readonly PageName[]) => pages.filter((p) => mayOpen(V, p)).map((p) => <PageRow key={p} to={p} />);
  return (
    <Page name="menu" sub={S.email}>
      <PendingBar />
      {GROUPS.map(({ label, pages }) => {
        const links = rows(pages);
        return links.length > 0 && <section key={label}><Heading>{t(label)}</Heading>{links}</section>;
      })}
      <Heading>Giling</Heading>
      {rows(LAST)}
      {V.canSee('report') && <div style={{ margin: '14px 0 4px' }}><ReportButton /></div>}
    </Page>
  );
}

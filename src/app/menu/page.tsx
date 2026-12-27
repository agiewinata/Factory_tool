'use client';

// "More" on the phone: the way to every page that is not in the menu at the bottom. (A computer has them all on the left.)
import { Rows, Section } from '@/components/ui/Layout';
import Page from '@/components/ui/Page';
import { PageRow } from '@/components/ui/PageLink';
import PendingBar from '@/components/ui/PendingBar';
import { Row } from '@/components/ui/Row';
import { GROUPS, mayOpen, type PageName } from '@/lib/pages';
import { useApp } from '@/lib/store';

export default function MenuPage() {
  const { S, V, t } = useApp();
  const rows = (pages: readonly PageName[]) => pages.filter((p) => mayOpen(V, p)).map((p) => <PageRow key={p} to={p} />);
  return (
    <Page name="menu" sub={S.email}>
      <PendingBar />
      {GROUPS.map(({ label, pages }) => {
        const links = rows(pages);
        return links.length > 0 && <Section key={label} title={t(label)}><Rows>{links}</Rows></Section>;
      })}
      <Section title={t('mills')}><Rows>{V.snaps.map((s) => <Row key={s.id} title={s.name} parts={[t('millWhat')]} icon="mill" to="mill" query={`?id=${s.id}`} data={{ 'data-mmill': s.id }} />)}</Rows></Section>
      <Section title={V.company}><Rows>{rows(['settings'])}</Rows></Section>
    </Page>
  );
}

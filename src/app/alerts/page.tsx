'use client';

// Everything that needs a look, equal things together, the most urgent on top. What was checked can be put back.
import { NeedGroup, wordsOf } from '@/components/shared/Needs';
import { Empty, Hint, Rows, Section } from '@/components/ui/Layout';
import Page from '@/components/ui/Page';
import { Row } from '@/components/ui/Row';
import { markChecked } from '@/lib/actions';
import { useApp } from '@/lib/store';

export default function AlertsPage() {
  const app = useApp(), { V, t } = app;
  return (
    <Page name="alerts">
      {!V.needs.length && <Empty>{t('allDone')}</Empty>}
      {V.needs.map((need) => <NeedGroup key={need.kind} need={need} />)}
      {V.needs.some((need) => need.items[0].sig) && <Hint>{t('sigHint')}</Hint>}
      {V.checked.length > 0 && (
        <Section title={t('checkedT')}>
          <Rows>
            {V.checked.map((a) => <Row key={a.id} title={wordsOf(app, a)[0]} parts={[wordsOf(app, a)[1]]}><button className="link" data-undone={a.id} onClick={() => markChecked([a.id], false)}>{t('checkBack')}</button></Row>)}
          </Rows>
        </Section>
      )}
    </Page>
  );
}

import { Button, Card, Screen } from '@/components/screen';
import { t } from '@/lib/i18n';

export default function Routes() {
  return (
    <Screen title={t('routes')}>
      <Button label={t('drawRoute')} />
      <Button label={t('importGpx')} kind="ghost" />
      <Card title={t('routes')} />
    </Screen>
  );
}

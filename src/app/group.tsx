import { Button, Card, Screen } from '@/components/screen';
import { t } from '@/lib/i18n';

export default function Group() {
  return (
    <Screen title={t('group')}>
      <Card title={t('createRide')} />
      <Button label={t('sos')} kind="danger" />
    </Screen>
  );
}

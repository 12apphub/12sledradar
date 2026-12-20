import { Card, Screen } from '@/components/screen';
import { t } from '@/lib/i18n';

export default function Today() {
  return (
    <Screen title={t('today')}>
      <Card title={t('rideScore')} />
      <Card title={t('laws')} />
    </Screen>
  );
}

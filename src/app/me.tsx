import { Card, Screen } from '@/components/screen';
import { t } from '@/lib/i18n';

export default function Me() {
  return (
    <Screen title={t('me')}>
      <Card title={t('garage')} />
      <Card title={t('offline')} />
      <Card title={t('pro')} />
    </Screen>
  );
}

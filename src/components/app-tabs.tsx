import { NativeTabs } from 'expo-router/native-tabs';

import { t } from '@/lib/i18n';
import { C } from '@/lib/theme';

const fallback = require('@/assets/images/tabIcons/home.png');

const tabs = [
  { name: 'index', label: t('map'), sf: 'map' },
  { name: 'routes', label: t('routes'), sf: 'point.topleft.down.to.point.bottomright.curvepath' },
  { name: 'today', label: t('today'), sf: 'sun.max' },
  { name: 'group', label: t('group'), sf: 'person.3' },
  { name: 'me', label: t('me'), sf: 'person.crop.circle' },
] as const;

export default function AppTabs() {
  return (
    <NativeTabs backgroundColor={C.bg} indicatorColor={C.panel2} labelStyle={{ selected: { color: C.accent } }} tintColor={C.accent}>
      {tabs.map((x) => (
        <NativeTabs.Trigger key={x.name} name={x.name}>
          <NativeTabs.Trigger.Label>{x.label}</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon sf={x.sf} src={fallback} renderingMode="template" />
        </NativeTabs.Trigger>
      ))}
    </NativeTabs>
  );
}

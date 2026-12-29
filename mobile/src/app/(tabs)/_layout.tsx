import { NativeTabs } from 'expo-router/native-tabs';

import { ACCENT } from '../../colors';

// sf는 iPhone, md는 Android에 들어 있는 아이콘의 이름이다.
export default function TabLayout() {
  return (
    <NativeTabs tintColor={ACCENT} disableTransparentOnScrollEdge>
      <NativeTabs.Trigger name="index">
        <NativeTabs.Trigger.Label>할 일</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="checklist" md="checklist" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="memos">
        <NativeTabs.Trigger.Label>메모</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="note.text" md="description" />
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}

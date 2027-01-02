import { NativeTabs } from 'expo-router/native-tabs';

import { useColors } from '../../theme';

// sf는 iPhone, md는 Android에 들어 있는 아이콘의 이름이다.
export default function TabLayout() {
  const colors = useColors();
  return (
    <NativeTabs tintColor={colors.accent} disableTransparentOnScrollEdge>
      <NativeTabs.Trigger name="index">
        <NativeTabs.Trigger.Label>오늘</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="sun.max" md="sunny" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="todos">
        <NativeTabs.Trigger.Label>할 일</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="checklist" md="checklist" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="schedules">
        <NativeTabs.Trigger.Label>일정</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="calendar" md="calendar_month" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="diaries">
        <NativeTabs.Trigger.Label>일기</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="book.closed" md="menu_book" />
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}

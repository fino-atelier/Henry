import { formatDate, formatTime, toDateString, toTimeString } from '../dates';

type Content = { title: string | null; body: string | null };

// 누른 알림을 팝업에 보여줄 글. 늦게 눌렀을 때 지난 소식임을 알 수 있도록 받은 때를 함께 쓴다.
export function describeOpened({ title, body }: Content, receivedAt: number, now: Date) {
  const received = new Date(receivedAt);
  const day = formatDate(toDateString(received), now);
  const time = `${day} ${formatTime(toTimeString(received))}에 받은 알림이에요.`;
  return { title: title || '알림', message: body ? `${body}\n\n${time}` : time };
}

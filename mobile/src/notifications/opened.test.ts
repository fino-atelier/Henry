import { describeOpened } from './opened';

const now = new Date(2027, 0, 3, 9, 0);

test('누른 알림의 내용과 받은 때를 함께 보여준다', () => {
  const content = { title: '규모 3.4 지진', body: '경북 경주시에서 지진이 났어요.' };
  expect(describeOpened(content, new Date(2027, 0, 2, 23, 5).getTime(), now)).toEqual({
    title: '규모 3.4 지진',
    message: '경북 경주시에서 지진이 났어요.\n\n어제 오후 11:05에 받은 알림이에요.',
  });
});

test('내용이 비어 있어도 보여줄 수 있다', () => {
  const opened = describeOpened({ title: null, body: null }, now.getTime(), now);
  expect(opened).toEqual({ title: '알림', message: '오늘 오전 9:00에 받은 알림이에요.' });
});

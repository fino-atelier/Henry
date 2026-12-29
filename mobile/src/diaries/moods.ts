// id는 기기에 저장되는 값이므로 바꾸지 않는다. 이름과 그림은 바꿔도 된다.
export const MOODS = [
  { id: 'happy', emoji: '😊', label: '기뻐요' },
  { id: 'excited', emoji: '🥰', label: '설레요' },
  { id: 'calm', emoji: '😌', label: '편안해요' },
  { id: 'proud', emoji: '🥹', label: '뿌듯해요' },
  { id: 'grateful', emoji: '🙏', label: '고마워요' },
  { id: 'soso', emoji: '😐', label: '그저 그래요' },
  { id: 'sad', emoji: '😢', label: '슬퍼요' },
  { id: 'anxious', emoji: '😟', label: '불안해요' },
  { id: 'annoyed', emoji: '😤', label: '짜증나요' },
  { id: 'angry', emoji: '😠', label: '화나요' },
  { id: 'tired', emoji: '😮‍💨', label: '지쳤어요' },
  { id: 'lonely', emoji: '🫥', label: '외로워요' },
] as const;

export type MoodId = (typeof MOODS)[number]['id'];

export const MAX_MOODS = 3;

// 고른 것을 다시 누르면 빠진다. 이미 3개를 골랐으면 더 고를 수 없다.
export function toggleMood(moods: MoodId[], id: MoodId): MoodId[] {
  if (moods.includes(id)) return moods.filter((mood) => mood !== id);
  return moods.length < MAX_MOODS ? [...moods, id] : moods;
}

export function formatMoods(moods: MoodId[]) {
  return moods
    .map((id) => MOODS.find((mood) => mood.id === id))
    .map((mood) => mood && `${mood.emoji} ${mood.label}`)
    .join(', ');
}

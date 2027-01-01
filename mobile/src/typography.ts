// 앱에서 쓰는 글자 크기는 모두 여기서 정한다. iPhone의 기본 글자 단계를 따른다.
export const type = {
  // 날씨 화면의 현재 기온
  display: { fontSize: 52 },
  // 탭 화면의 제목
  largeTitle: { fontSize: 34, fontWeight: '700' },
  title2: { fontSize: 22, fontWeight: '700' },
  // 화면 안의 묶음 제목
  title3: { fontSize: 20, fontWeight: '600' },
  // 강조할 본문과 버튼
  headline: { fontSize: 17, fontWeight: '600' },
  body: { fontSize: 17 },
  callout: { fontSize: 16 },
  // 본문에 딸린 설명
  subheadline: { fontSize: 15 },
  // 출처, 안내 문구처럼 가장 작은 글자
  footnote: { fontSize: 13 },
} as const;

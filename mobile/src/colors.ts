// 앱에서 쓰는 색은 모두 여기서 정한다. 글자는 배경과의 대비가 4.5:1을 넘어야 한다.
export const light = {
  background: '#fff',
  // 아래에서 올라오는 입력 창
  sheet: '#fff',
  card: '#faf3ef',
  field: '#f2f4f7',
  // 앱을 전환할 때 내용을 가리는 신사 화면. 시작 화면(app.json)과 같은 색이다.
  cover: '#fff7ec',

  text: '#101828',
  textSecondary: '#475467',
  textTertiary: '#667085',
  chipText: '#344054',
  separator: '#d0d5dd',
  // 입력 칸처럼 눌러서 쓰는 것의 테두리
  border: '#98a2b3',

  // 로고의 테라코타(#d97757)를 흰 배경에서 잘 읽히도록 어둡게 한 색이다.
  accent: '#b9512f',
  // 흰 글자를 올리는 버튼과 선택 표시의 배경
  accentFill: '#b9512f',
  onAccent: '#fff',
  // 연한 테라코타 배경과 그 위의 작은 글자
  accentSoft: '#fff1ea',
  onAccentSoft: '#a84728',

  danger: '#b42318',
  saturday: '#175cd3',

  // 관리자 지도와 같은 뜻의 색이다. 경보는 빨강, 주의보는 테라코타, 아직 발효 전이면 노랑.
  alert: {
    warning: { color: '#9b0821', backgroundColor: '#fdecee' },
    advisory: { color: '#a8431f', backgroundColor: '#fdf0ea' },
    upcoming: { color: '#7a5d00', backgroundColor: '#fdf6d8' },
  },
};

export type Colors = typeof light;

// iPhone의 기본 앱처럼 바탕은 검게, 그 위에 올라오는 것은 조금 밝게 한다.
export const dark: Colors = {
  background: '#000',
  sheet: '#1c1c1e',
  card: '#2a1c15',
  field: '#2c2c2e',
  cover: '#1a110c',

  text: '#f2f4f7',
  textSecondary: '#c4cad4',
  textTertiary: '#98a2b3',
  chipText: '#d0d5dd',
  separator: '#38383a',
  border: '#7c8494',

  accent: '#ec8f6e',
  accentFill: '#b9512f',
  onAccent: '#fff',
  accentSoft: '#3a2118',
  onAccentSoft: '#f4a98c',

  danger: '#ff8a7a',
  saturday: '#84b4ff',

  alert: {
    warning: { color: '#ff9aa6', backgroundColor: '#3a1016' },
    advisory: { color: '#f5a583', backgroundColor: '#351a10' },
    upcoming: { color: '#eecb58', backgroundColor: '#2e2608' },
  },
};

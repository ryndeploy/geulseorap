// 쓰기 화면에서 고를 수 있는 글꼴.
// 웹 글꼴은 사이트에 같이 올려 두어서(next/font) 어느 컴퓨터에서나 똑같이 보여요.
// 컴퓨터 글꼴은 그 컴퓨터에 깔려 있을 때만 보이고, 없으면 기본 글꼴로 보여요.
// 글에는 CSS 글꼴 값을 그대로 저장해요. 진짜 글꼴 이름도 같이 넣어서 내보내기(6단계)에서 읽을 수 있게 해요.
export type FontChoice = { label: string; value: string; web: boolean };

export const FONTS: FontChoice[] = [
  { label: "나눔명조", value: "var(--f-nanum-myeongjo), 'Nanum Myeongjo', serif", web: true },
  { label: "나눔고딕", value: "var(--f-nanum-gothic), 'Nanum Gothic', sans-serif", web: true },
  { label: "본명조", value: "var(--f-noto-serif), 'Noto Serif KR', serif", web: true },
  { label: "고운바탕", value: "var(--f-gowun-batang), 'Gowun Batang', serif", web: true },
  { label: "고운돋움", value: "var(--f-gowun-dodum), 'Gowun Dodum', sans-serif", web: true },
  { label: "나눔손글씨 펜", value: "var(--f-nanum-pen), 'Nanum Pen Script', cursive", web: true },
  { label: "맑은 고딕", value: "'Malgun Gothic', '맑은 고딕', sans-serif", web: false },
  { label: "바탕", value: "Batang, '바탕', serif", web: false },
  { label: "굴림", value: "Gulim, '굴림', sans-serif", web: false },
  { label: "궁서", value: "Gungsuh, '궁서', serif", web: false },
  { label: "함초롬바탕", value: "'HCR Batang', '함초롬바탕', serif", web: false },
];

// 저장된 값(브라우저가 조금 바꿔 쓸 수 있어요)을 목록의 글꼴로 맞춰요.
export function findFont(value: string | undefined | null): FontChoice | undefined {
  if (!value) return undefined;
  const norm = (v: string) => v.replace(/["'\s]/g, "").toLowerCase();
  const v = norm(value);
  return FONTS.find((f) => norm(f.value) === v) ?? FONTS.find((f) => v.includes(norm(f.value.split(",")[1] ?? f.value)));
}

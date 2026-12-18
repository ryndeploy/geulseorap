import type { Metadata } from "next";
import { ComingSoon } from "../components/ComingSoon";

export const metadata: Metadata = { title: "메모장 · 글서랍" };

export default function MemoPage() {
  return (
    <ComingSoon
      title="메모장"
      lead="설정, 자료, 아이디어처럼 글이 아닌 것들을 적어 두는 곳이에요."
      step="4단계에서 만들어요"
      points={["메모 목록", "새 메모 만들기", "작품에 메모 붙여 두기"]}
    />
  );
}

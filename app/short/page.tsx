import type { Metadata } from "next";
import { ComingSoon } from "../components/ComingSoon";

export const metadata: Metadata = { title: "단편 · 글서랍" };

export default function ShortPage() {
  return (
    <ComingSoon
      title="단편"
      lead="한 편으로 끝나는 글을 카드로 모아 두는 서랍이에요."
      step="4단계에서 만들어요"
      points={["단편 카드 목록", "새 단편 만들기", "카드를 누르면 에디터로 이어 쓰기"]}
    />
  );
}

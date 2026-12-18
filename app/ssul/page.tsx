import type { Metadata } from "next";
import { ComingSoon } from "../components/ComingSoon";

export const metadata: Metadata = { title: "썰 · 글서랍" };

export default function SsulPage() {
  return (
    <ComingSoon
      title="썰"
      lead="짧은 썰과 떠오른 장면을 작은 카드로 쌓아 두는 서랍이에요."
      step="4단계에서 만들어요"
      points={["작은 썰 카드", "태그로 묶어 보기", "썰을 단편이나 장편으로 옮기기"]}
    />
  );
}

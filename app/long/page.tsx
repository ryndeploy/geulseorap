import type { Metadata } from "next";
import { ComingSoon } from "../components/ComingSoon";

export const metadata: Metadata = { title: "장편 · 글서랍" };

export default function LongPage() {
  return (
    <ComingSoon
      title="장편"
      lead="여러 화로 이어지는 긴 글을 작품, 부, 화로 나눠 정리하는 서랍이에요."
      step="4단계에서 만들어요"
      points={[
        "작품 목록과 새 작품 만들기",
        "작품에 들어가면 부와 화 목록",
        "화 더하기, 순서 바꾸기",
        "화를 누르면 에디터로 이어 쓰기",
      ]}
    />
  );
}

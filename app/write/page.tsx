import type { Metadata } from "next";
import { Suspense } from "react";
import { Writer } from "./Writer";

export const metadata: Metadata = { title: "글 쓰기 · 글서랍" };

export default function WritePage() {
  return (
    <Suspense fallback={<main className="page"><p className="hint">글을 여는 중이에요.</p></main>}>
      <Writer />
    </Suspense>
  );
}

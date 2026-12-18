import type { Metadata } from "next";
import { Suspense } from "react";
import { WorkView } from "./WorkView";

export const metadata: Metadata = { title: "작품 · 글서랍" };

export default function WorkPage() {
  return (
    <Suspense fallback={<main className="page"><p className="hint">작품을 여는 중이에요.</p></main>}>
      <WorkView />
    </Suspense>
  );
}

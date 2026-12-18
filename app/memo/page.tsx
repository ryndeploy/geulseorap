import type { Metadata } from "next";
import { PieceBoard } from "../components/PieceBoard";

export const metadata: Metadata = { title: "메모장 · 글서랍" };

export default function MemoPage() {
  return <PieceBoard kind="memo" />;
}

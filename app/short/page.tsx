import type { Metadata } from "next";
import { PieceBoard } from "../components/PieceBoard";

export const metadata: Metadata = { title: "단편 · 글서랍" };

export default function ShortPage() {
  return <PieceBoard kind="short" />;
}

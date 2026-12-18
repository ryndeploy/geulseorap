import type { Metadata } from "next";
import { PieceBoard } from "../components/PieceBoard";

export const metadata: Metadata = { title: "썰 · 글서랍" };

export default function SsulPage() {
  return <PieceBoard kind="ssul" />;
}

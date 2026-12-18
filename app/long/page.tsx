import type { Metadata } from "next";
import { WorkList } from "./WorkList";

export const metadata: Metadata = { title: "장편 · 글서랍" };

export default function LongPage() {
  return <WorkList />;
}

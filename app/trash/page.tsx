import type { Metadata } from "next";
import { TrashView } from "./TrashView";

export const metadata: Metadata = { title: "휴지통 · 글서랍" };

export default function TrashPage() {
  return <TrashView />;
}

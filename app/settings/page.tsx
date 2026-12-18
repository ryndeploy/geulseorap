import type { Metadata } from "next";
import { SettingsView } from "./SettingsView";

export const metadata: Metadata = { title: "설정 · 글서랍" };

export default function SettingsPage() {
  return <SettingsView />;
}

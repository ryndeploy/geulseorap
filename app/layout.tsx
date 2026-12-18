import type { Metadata } from "next";
import { Shell } from "./components/Shell";
import { themeScript } from "./components/theme";
import "./globals.css";
import { webFontVars } from "./webFonts";

export const metadata: Metadata = {
  title: "글서랍",
  description: "장편, 단편, 썰, 메모를 한곳에 정리하는 작가용 글 서랍",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ko" className={webFontVars} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>
        <Shell>{children}</Shell>
      </body>
    </html>
  );
}

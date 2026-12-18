"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { FirstVisitNotice } from "./Notices";
import { StorageProvider, useStorage } from "./StorageContext";
import { ThemePicker } from "./ThemePicker";

export const NAV = [
  { href: "/", label: "홈", icon: "⌂" },
  { href: "/long/", label: "장편", icon: "▤" },
  { href: "/short/", label: "단편", icon: "▭" },
  { href: "/ssul/", label: "썰", icon: "✎" },
  { href: "/memo/", label: "메모장", icon: "☰" },
];

function isActive(pathname: string, href: string) {
  const clean = pathname.replace(/\/+$/, "") || "/";
  const target = href.replace(/\/+$/, "") || "/";
  return target === "/" ? clean === "/" : clean === target || clean.startsWith(target + "/");
}

function SidebarStorage() {
  const { backup } = useStorage();
  return (
    <div className="side-storage">
      <p>
        <span className="dot" aria-hidden="true" />
        브라우저에 저장 중
      </p>
      <div className="row">
        <button className="small" onClick={backup}>
          백업
        </button>
        <Link href="/#storage" className="small-link">
          자세히
        </Link>
      </div>
    </div>
  );
}

export function Shell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();

  return (
    <StorageProvider>
      <FirstVisitNotice />
      <div className="shell">
        <aside className="sidebar">
          <Link href="/" className="brand">
            글서랍
          </Link>
          <nav aria-label="서랍">
            <ul>
              {NAV.map((n) => (
                <li key={n.href}>
                  <Link
                    href={n.href}
                    className={isActive(pathname, n.href) ? "nav-item on" : "nav-item"}
                    aria-current={isActive(pathname, n.href) ? "page" : undefined}
                  >
                    <span className="nav-icon" aria-hidden="true">
                      {n.icon}
                    </span>
                    {n.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
          <div className="side-bottom">
            <p className="side-label">테마</p>
            <ThemePicker />
            <SidebarStorage />
          </div>
        </aside>
        <div className="content">{children}</div>
      </div>
      <nav className="tabbar" aria-label="서랍">
        {NAV.map((n) => (
          <Link
            key={n.href}
            href={n.href}
            className={isActive(pathname, n.href) ? "tab on" : "tab"}
            aria-current={isActive(pathname, n.href) ? "page" : undefined}
          >
            <span className="nav-icon" aria-hidden="true">
              {n.icon}
            </span>
            <span>{n.label}</span>
          </Link>
        ))}
      </nav>
    </StorageProvider>
  );
}

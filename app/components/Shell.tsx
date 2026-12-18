"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { NewPieceProvider, useNewPiece } from "./NewPiece";
import { FirstVisitNotice } from "./Notices";
import { SettingsProvider } from "./Settings";
import { StorageProvider, useStorage } from "./StorageContext";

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

function NavLink({ href, label, icon, pathname, extra }: { href: string; label: string; icon: string; pathname: string; extra?: React.ReactNode }) {
  const on = isActive(pathname, href);
  return (
    <Link href={href} className={on ? "nav-item on" : "nav-item"} aria-current={on ? "page" : undefined}>
      <span className="nav-icon" aria-hidden="true">
        {icon}
      </span>
      {label}
      {extra}
    </Link>
  );
}

function Sidebar({ pathname }: { pathname: string }) {
  const { backup, trashCount } = useStorage();
  const openNew = useNewPiece();
  return (
    <aside className="sidebar">
      <Link href="/" className="brand">
        글서랍
      </Link>
      <button className="primary new-main" onClick={() => openNew()}>
        + 새 글
      </button>
      <nav aria-label="서랍">
        <ul>
          {NAV.map((n) => (
            <li key={n.href}>
              <NavLink {...n} pathname={pathname} />
            </li>
          ))}
        </ul>
      </nav>
      <div className="side-bottom">
        <ul>
          <li>
            <NavLink
              href="/trash/"
              label="휴지통"
              icon="🗑"
              pathname={pathname}
              extra={trashCount > 0 ? <span className="count">{trashCount}</span> : null}
            />
          </li>
          <li>
            <NavLink href="/settings/" label="설정" icon="⚙" pathname={pathname} />
          </li>
        </ul>
        <div className="side-storage">
          <p>
            <span className="dot" aria-hidden="true" />
            브라우저에 저장 중
          </p>
          <div className="row">
            <button className="small" onClick={backup}>
              백업
            </button>
            <Link href="/settings/#storage" className="small-link">
              자세히
            </Link>
          </div>
        </div>
      </div>
    </aside>
  );
}

// 폰에서 오른쪽 아래에 떠 있는 + 버튼
function Fab({ pathname }: { pathname: string }) {
  const openNew = useNewPiece();
  const hide = ["/write", "/settings", "/trash"].some((p) => pathname.startsWith(p));
  if (hide) return null;
  return (
    <button className="fab" onClick={() => openNew()} aria-label="새 글">
      +
    </button>
  );
}

export function Shell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  // 글을 열면 한글처럼 쓰기 화면이 창 전체를 써요. 메뉴는 숨기고 "← 목록"으로 돌아가요.
  const editing = pathname.startsWith("/write");

  return (
    <SettingsProvider>
      <StorageProvider>
        <NewPieceProvider>
          <FirstVisitNotice />
          {editing ? (
            children
          ) : (
            <>
          <div className="shell">
            <Sidebar pathname={pathname} />
            <div className="content">{children}</div>
          </div>
          <Fab pathname={pathname} />
          <nav className="tabbar" aria-label="서랍">
            {NAV.map((n) => {
              const on = isActive(pathname, n.href);
              return (
                <Link key={n.href} href={n.href} className={on ? "tab on" : "tab"} aria-current={on ? "page" : undefined}>
                  <span className="nav-icon" aria-hidden="true">
                    {n.icon}
                  </span>
                  <span>{n.label}</span>
                </Link>
              );
            })}
          </nav>
            </>
          )}
        </NewPieceProvider>
      </StorageProvider>
    </SettingsProvider>
  );
}

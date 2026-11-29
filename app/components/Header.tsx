"use client";
import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, X } from "lucide-react";
import Logo from "./Logo";
import Button from "./Button";
import { NAV } from "./nav";

export default function Header() {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const link = (active: boolean) =>
    `text-sm font-medium transition-colors ${
      active ? "text-primary font-semibold" : "text-muted hover:text-primary"
    }`;

  return (
    <header className="sticky top-0 z-50 border-b border-line bg-blush/90 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4">
        <Logo />
        <nav className="hidden items-center gap-6 lg:flex">
          {NAV.map(n => (
            <Link key={n.href} href={n.href} className={link(path === n.href)}>
              {n.label}
            </Link>
          ))}
          <Button href="/studio" size="sm">Open Studio</Button>
        </nav>
        <button
          className="lg:hidden"
          aria-label="Toggle menu"
          onClick={() => setOpen(!open)}
        >
          {open ? <X /> : <Menu />}
        </button>
      </div>
      {open && (
        <nav className="flex flex-col gap-3 border-t border-line px-4 py-4 lg:hidden">
          {NAV.map(n => (
            <Link
              key={n.href}
              href={n.href}
              onClick={() => setOpen(false)}
              className={link(path === n.href)}
            >
              {n.label}
            </Link>
          ))}
          <Button href="/studio" size="sm">Open Studio</Button>
        </nav>
      )}
    </header>
  );
}

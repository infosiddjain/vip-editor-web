import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { ArrowRight, Check } from "lucide-react";

type Props = {
  icon: LucideIcon;
  title: string;
  text: string;
  points?: string[];
  href?: string;
  cta?: string;
};

export default function FeatureCard({ icon: Icon, title, text, points, href, cta }: Props) {
  return (
    <div className="flex flex-col rounded-2xl border border-line bg-white p-6 shadow-sm transition hover:-translate-y-1 hover:shadow-md">
      <span className="mb-4 grid size-12 place-items-center rounded-xl bg-primary text-accent">
        <Icon size={24} />
      </span>
      <h3 className="font-display text-xl font-bold">{title}</h3>
      <p className="mt-2 text-sm text-muted">{text}</p>
      {points && (
        <ul className="mt-4 space-y-2 text-sm">
          {points.map(p => (
            <li key={p} className="flex items-center gap-2">
              <Check size={16} className="shrink-0 text-accent" /> {p}
            </li>
          ))}
        </ul>
      )}
      {href && (
        <Link
          href={href}
          className="mt-auto inline-flex items-center gap-1.5 pt-5 text-sm font-semibold text-primary hover:underline"
        >
          <span>{cta ?? "Open"}</span>
          <ArrowRight size={15} />
        </Link>
      )}
    </div>
  );
}

import { ICONS, type IconName } from "@/lib/icons";

export type { IconName };

export function Icon({ name, className = "" }: { name: IconName; className?: string }) {
  return (
    <svg viewBox="0 0 256 256" fill="currentColor" aria-hidden="true" className={`icon ${className}`}>
      <path d={ICONS[name]} />
    </svg>
  );
}

import {
  BookOpen,
  Building2,
  ClipboardList,
  Gavel,
  Globe2,
  Hourglass,
  Landmark,
  Map,
  MessageSquareText,
  Network,
  Scale,
  ScrollText,
  Sigma,
  Vote,
} from 'lucide-react';

const ICON_MAP: Record<
  string,
  React.ComponentType<{ className?: string; 'aria-hidden'?: boolean | 'true' | 'false' }>
> = {
  ScrollText,
  Landmark,
  Map,
  Hourglass,
  Network,
  MessageSquareText,
  Vote,
  Building2,
  ClipboardList,
  Globe2,
  Scale,
  Gavel,
  Sigma,
  BookOpen,
};

export function DomainIcon({ name, className = 'w-4 h-4' }: { name: string; className?: string }) {
  const Icon = ICON_MAP[name] || ScrollText;
  return <Icon className={className} aria-hidden="true" />;
}

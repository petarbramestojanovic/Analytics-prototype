import { Pill } from '@/components/ui';

/** An industry wherever one is shown as a label — the lilac chip. One component
 *  so every place reads the same. */
export function IndustryPill({ industry, title, className }: { industry: string; title?: string; className?: string }) {
  return (
    <Pill tone="purple" title={title} className={className}>
      {industry}
    </Pill>
  );
}

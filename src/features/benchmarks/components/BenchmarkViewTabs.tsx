import type { ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import { GitCompareArrows, Layers, Trophy } from 'lucide-react';
import { useI18n } from '@/i18n';
import { Tabs } from '@/components/ui';
import { BENCHMARK_VIEWS, type BenchmarkView } from '../lib/benchmarkView';

const ICONS = { rankings: Trophy, compare: GitCompareArrows, mechanics: Layers } as const;

/** Rankings / Compare / Mechanics — the three ways into the benchmarks, kept in
 *  the URL so a link opens the same view. */
export function BenchmarkViewTabs({
  view,
  actions,
}: {
  view: BenchmarkView;
  /** Page-level controls, right of the tabs. */
  actions?: ReactNode;
}) {
  const { t } = useI18n();
  const [, setParams] = useSearchParams();
  const tabs = (
    <Tabs
      onPage
      value={view}
      onChange={(next) =>
        setParams(
          (prev) => {
            const params = new URLSearchParams(prev);
            params.set('view', next);
            return params;
          },
          { replace: true },
        )
      }
      groupLabel={t('benchmarks.view.label')}
      options={BENCHMARK_VIEWS.map((value) => {
        const Icon = ICONS[value];
        return {
          value,
          label: (
            <span className="inline-flex items-center gap-2">
              <Icon size={15} />
              {t(`benchmarks.view.${value}`)}
            </span>
          ),
        };
      })}
    />
  );
  if (!actions) return <div className="mb-5">{tabs}</div>;
  return (
    <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
      {tabs}
      {actions}
    </div>
  );
}

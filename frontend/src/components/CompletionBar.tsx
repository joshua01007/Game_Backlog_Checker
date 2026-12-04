import { useId } from 'react';
import type { StatsResponse } from '../types/backlog';

interface CompletionBarProps {
  stats: StatsResponse;
}

export function CompletionBar({ stats }: CompletionBarProps) {
  const labelId = useId();

  return (
    <section
      aria-labelledby={labelId}
      className="rounded-xl border border-slate-800 bg-slate-900/75 p-5 shadow-sm"
    >
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h2 id={labelId} className="text-sm font-semibold uppercase tracking-wider text-slate-300">
            Backlog Completion
          </h2>
          <p className="text-xs text-slate-400">
            {stats.completed_games} completed out of {stats.total_games} tracked{' '}
            {stats.total_games === 1 ? 'game' : 'games'}
          </p>
        </div>
        <div className="flex items-center gap-4 text-xs text-slate-400">
          <span>Backlog: {stats.backlog_games}</span>
          <span>Playing: {stats.playing_games}</span>
          <span className="text-lg font-bold tabular-nums text-emerald-400">
            {stats.completion_percent.toFixed(1)}%
          </span>
        </div>
      </div>

      <progress
        aria-labelledby={labelId}
        max={100}
        value={stats.completion_percent}
        className="backlog-progress block h-3.5 w-full"
      />
    </section>
  );
}

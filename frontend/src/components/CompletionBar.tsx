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
      className="rounded-2xl border border-zinc-800/80 bg-[#111114] px-6 py-4"
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-baseline gap-4">
          <h2
            id={labelId}
            className="text-xs font-semibold tracking-[0.18em] text-zinc-400 uppercase"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Completion
          </h2>
          <p className="text-xs text-zinc-500">
            <span className="font-mono text-zinc-300">{stats.completed_games}</span> of{' '}
            <span className="font-mono text-zinc-300">{stats.total_games}</span>{' '}
            {stats.total_games === 1 ? 'title' : 'titles'} finished
          </p>
        </div>

        <div className="flex items-center gap-6 text-xs text-zinc-400">
          <span className="tracking-wide">
            Backlog <strong className="ml-1 font-mono font-medium text-zinc-200">{stats.backlog_games}</strong>
          </span>
          <span className="tracking-wide">
            Playing <strong className="ml-1 font-mono font-medium text-zinc-200">{stats.playing_games}</strong>
          </span>
          <span className="font-mono text-lg font-semibold tabular-nums text-emerald-400">
            {stats.completion_percent.toFixed(1)}%
          </span>
        </div>
      </div>

      <progress
        aria-labelledby={labelId}
        max={100}
        value={stats.completion_percent}
        className="backlog-progress block h-2.5 w-full"
      />
    </section>
  );
}

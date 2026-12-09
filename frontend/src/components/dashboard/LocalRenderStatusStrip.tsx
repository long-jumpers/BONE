import React from 'react';
import { Loader2 } from 'lucide-react';
import { ReservationJob } from '../../types/models';

export interface LocalRenderStatusStripProps {
  jobs: ReservationJob[];
}

export const LocalRenderStatusStrip: React.FC<LocalRenderStatusStripProps> = ({ jobs }) => {
  if (!jobs || jobs.length === 0) {
    return null;
  }

  const current = jobs[0];
  const queuedCount = jobs.length - 1;

  return (
    <div
      className="bg-[#DCFCE7]/55 border border-[#15803D]/20 rounded-[12px] px-4 py-2.5 flex items-center justify-between gap-3 flex-shrink-0 select-none"
      role="status"
      aria-live="polite"
    >
      <div className="flex items-center gap-2.5 min-w-0">
        <Loader2
          className="w-4 h-4 text-[#15803D] animate-spin flex-shrink-0"
          strokeWidth={1.8}
        />
        <span className="text-xs font-semibold text-[#15803D] flex-shrink-0">
          MP4 動画をローカル書き出し中
        </span>
        <span
          className="text-xs font-medium text-[#111111] truncate"
          title={current.video_name}
        >
          {current.video_name}
        </span>
        {queuedCount > 0 && (
          <span className="px-2 py-0.5 rounded-[6px] bg-white/80 border border-[#15803D]/20 text-[11px] font-medium text-[#15803D] tabular-nums flex-shrink-0">
            ほか {queuedCount} 件待機
          </span>
        )}
      </div>

      <span className="text-[11px] text-[#15803D]/85 flex-shrink-0">
        解析を中断しても書き出しは継続されます
      </span>
    </div>
  );
};

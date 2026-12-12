import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Pause, Play, Trash2 } from 'lucide-react';
import { LogEntry } from '../../types/models';

export interface ExecutionLogBoxProps {
  logs: LogEntry[];
  onClear: () => void;
  className?: string;
}

const BOTTOM_THRESHOLD_PX = 20;

export const ExecutionLogBox: React.FC<ExecutionLogBoxProps> = ({
  logs,
  onClear,
  className = '',
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [autoScroll, setAutoScroll] = useState<boolean>(true);

  // Separate user-initiated scroll gestures from programmatic scrollTop updates / DOM growth
  const userInteractingRef = useRef<boolean>(false);
  const pointerDraggingRef = useRef<boolean>(false);
  const userGestureTimerRef = useRef<number | null>(null);
  const lastScrollTopRef = useRef<number>(0);

  const markTransientUserGesture = () => {
    userInteractingRef.current = true;
    if (userGestureTimerRef.current !== null) {
      window.clearTimeout(userGestureTimerRef.current);
    }
    userGestureTimerRef.current = window.setTimeout(() => {
      userGestureTimerRef.current = null;
      if (!pointerDraggingRef.current) {
        userInteractingRef.current = false;
      }
    }, 300);
  };

  useEffect(() => {
    const handlePointerEnd = () => {
      pointerDraggingRef.current = false;
      if (userGestureTimerRef.current === null) {
        userInteractingRef.current = false;
      }
    };
    window.addEventListener('pointerup', handlePointerEnd);
    window.addEventListener('pointercancel', handlePointerEnd);
    window.addEventListener('touchend', handlePointerEnd);
    return () => {
      window.removeEventListener('pointerup', handlePointerEnd);
      window.removeEventListener('pointercancel', handlePointerEnd);
      window.removeEventListener('touchend', handlePointerEnd);
      if (userGestureTimerRef.current !== null) {
        window.clearTimeout(userGestureTimerRef.current);
        userGestureTimerRef.current = null;
      }
    };
  }, []);

  // Synchronously snap to bottom before paint so rapid multi-line bursts never fall behind
  useLayoutEffect(() => {
    if (!autoScroll || !containerRef.current) return;
    const el = containerRef.current;
    el.scrollTop = el.scrollHeight;
    lastScrollTopRef.current = el.scrollTop;
  }, [logs, autoScroll]);

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    markTransientUserGesture();
    if (e.deltaY < 0 && autoScroll) {
      const el = containerRef.current;
      if (el && el.scrollHeight > el.clientHeight) {
        setAutoScroll(false);
      }
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = containerRef.current;
    if (!el) return;
    // Detect scrollbar thumb interaction (right edge of the scroll container)
    const rect = el.getBoundingClientRect();
    const isNearScrollbar = e.clientX >= rect.right - 22;
    if (isNearScrollbar) {
      pointerDraggingRef.current = true;
      userInteractingRef.current = true;
    }
  };

  const handleTouchStart = () => {
    pointerDraggingRef.current = true;
    userInteractingRef.current = true;
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowUp' || e.key === 'PageUp' || e.key === 'Home') {
      markTransientUserGesture();
      if (autoScroll) {
        setAutoScroll(false);
      }
    } else if (e.key === 'ArrowDown' || e.key === 'PageDown' || e.key === 'End') {
      markTransientUserGesture();
    }
  };

  const handleScroll = () => {
    const el = containerRef.current;
    if (!el) return;
    const { scrollTop, scrollHeight, clientHeight } = el;
    const isAtBottom = scrollHeight - scrollTop - clientHeight < BOTTOM_THRESHOLD_PX;
    const scrolledUp = scrollTop < lastScrollTopRef.current - 2;
    lastScrollTopRef.current = scrollTop;

    if (autoScroll) {
      // Only detach auto-scroll when the user actively scrolled upward away from bottom
      if (userInteractingRef.current && scrolledUp && !isAtBottom) {
        setAutoScroll(false);
      }
    } else if (userInteractingRef.current && isAtBottom) {
      // Resume auto-scroll when the user scrolls back to the bottom
      setAutoScroll(true);
    }
  };

  const getTagClass = (tag: LogEntry['tag']) => {
    switch (tag) {
      case 'heading':
        return 'text-white font-semibold';
      case 'error':
        return 'text-[#FCA5A5] bg-[#EF4444]/15 px-1.5 py-0.5 rounded-[4px]';
      case 'system':
        return 'text-[#A1A1AA]';
      default:
        return 'text-[#D4D4D8]';
    }
  };

  return (
    <section
      className={`flex-1 min-h-0 bg-[#111111] text-white rounded-[14px] p-4 flex flex-col overflow-hidden ${className}`}
    >
      {/* Log Header */}
      <div className="flex items-center justify-between pb-2.5 border-b border-white/[0.08] flex-shrink-0 select-none">
        <div className="flex items-center gap-2">
          <h2 className="text-xs font-medium text-white">実行ログ</h2>
          {logs.length > 0 && (
            <span className="text-[11px] font-mono text-[#A1A1AA] tabular-nums">
              {logs.length}
            </span>
          )}
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setAutoScroll(!autoScroll)}
            className="flex items-center gap-1 text-[11px] text-[#A1A1AA] hover:text-white transition-colors cursor-pointer"
            title={autoScroll ? '自動スクロールを一時停止' : '自動スクロールを再開'}
          >
            {autoScroll ? (
              <Pause className="w-3 h-3" strokeWidth={1.6} />
            ) : (
              <Play className="w-3 h-3" strokeWidth={1.6} />
            )}
            <span>{autoScroll ? '追従中' : '停止中'}</span>
          </button>

          <button
            type="button"
            onClick={onClear}
            className="flex items-center gap-1 text-[11px] text-[#A1A1AA] hover:text-white transition-colors cursor-pointer"
            title="ログをクリア"
          >
            <Trash2 className="w-3 h-3" strokeWidth={1.6} />
            <span>クリア</span>
          </button>
        </div>
      </div>

      {/* Scrollable Monospace Log Body */}
      <div
        ref={containerRef}
        tabIndex={0}
        onScroll={handleScroll}
        onWheel={handleWheel}
        onPointerDown={handlePointerDown}
        onTouchStart={handleTouchStart}
        onKeyDown={handleKeyDown}
        className="flex-1 min-h-0 pt-2.5 overflow-y-auto font-mono text-[11.5px] leading-[1.55] whitespace-pre-wrap break-all select-text dark-scrollbar tabular-nums focus:outline-none"
      >
        {logs.length === 0 ? (
          <div className="text-[#A1A1AA]">ログ待機中</div>
        ) : (
          logs.map((log) => (
            <div key={log.id} className={`${getTagClass(log.tag)} py-0.5`}>
              {log.text}
            </div>
          ))
        )}
      </div>
    </section>
  );
};

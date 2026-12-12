import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ColabCliStatus,
  ColabConfig,
  ColabHealthInfo,
  ExecutionTarget,
  InitialDataPayload,
  JobSettings,
  LogEntry,
  PoseEngineType,
  ReservationDraft,
  ReservationJob,
  RightViewType,
  SystemInfo,
} from './types/models';
import {
  getBackendApi,
  isPyWebViewHost,
  subscribeToFilesDropped,
  subscribeToJobFinished,
  subscribeToJobLogBatch,
  subscribeToJobProgress,
  subscribeToJobStarted,
  subscribeToQueueStatus,
  subscribeToQueueUpdate,
  subscribeToThumbnail,
  waitForBackendApi,
} from './api/pywebview';
import { MainLayout } from './components/layout/MainLayout';
import { TopHeader } from './components/layout/TopHeader';
import { StatusSummaryStrip } from './components/dashboard/StatusSummaryStrip';
import { LocalRenderStatusStrip } from './components/dashboard/LocalRenderStatusStrip';
import { VideoPreviewCanvas } from './components/left_monitor/VideoPreviewCanvas';
import { ExecutionLogBox } from './components/left_monitor/ExecutionLogBox';
import { QueueListView } from './components/queue/QueueListView';
import { QueueFilterMode } from './components/queue/QueueToolbar';
import {
  AddReservationDraft,
  AddReservationView,
} from './components/add_reservation/AddReservationView';
import { SettingsDraftState, SettingsView } from './components/settings/SettingsView';
import { ColabConnectionModal } from './components/colab/ColabConnectionModal';

const DEFAULT_COLAB_CONFIG: ColabConfig = {
  execution_target: 'local',
  colab_mode: 'cli_ssh',
  server_url: '',
  api_token: '',
  remember_token: false,
  cli_gpu: 'T4',
  cli_high_mem: false,
  cli_use_drive_cache: false,
  cli_idle_timeout_minutes: 30,
  last_health: null,
  cli_status: null,
};

const createEmptyAddDraft = (parentRoot = ''): AddReservationDraft => ({
  videos: [],
  singleDest: '',
  customDestTouched: false,
  parentRoot,
  parentRootTouched: false,
});

const EMPTY_WIRE_DRAFT: ReservationDraft = {
  version: 1,
  videos: [],
  single_dest: '',
  custom_dest_touched: false,
  parent_root: '',
  parent_root_touched: false,
};

const toWireDraft = (draft: AddReservationDraft): ReservationDraft => ({
  version: 1,
  videos: draft.videos,
  single_dest: draft.customDestTouched ? draft.singleDest : '',
  custom_dest_touched: draft.customDestTouched,
  parent_root: draft.parentRootTouched ? draft.parentRoot : '',
  parent_root_touched: draft.parentRootTouched,
});

const fromWireDraft = (
  wire: ReservationDraft | undefined,
  fallbackRoot: string
): AddReservationDraft => {
  if (!wire) {
    return createEmptyAddDraft(fallbackRoot);
  }
  const parentTouched = Boolean(wire.parent_root_touched && wire.parent_root);
  return {
    videos: Array.isArray(wire.videos) ? wire.videos : [],
    singleDest: wire.custom_dest_touched ? wire.single_dest || '' : '',
    customDestTouched: Boolean(wire.custom_dest_touched),
    parentRoot: parentTouched ? wire.parent_root : fallbackRoot,
    parentRootTouched: parentTouched,
  };
};

const getParentDirectory = (folderPath: string): string => {
  const trimmed = (folderPath || '').replace(/[\\/]+$/, '');
  const idx = Math.max(trimmed.lastIndexOf('\\'), trimmed.lastIndexOf('/'));
  if (idx <= 0) return '';
  // Preserve drive root like "C:\"
  const candidate = trimmed.slice(0, idx);
  if (/^[a-zA-Z]:$/.test(candidate)) {
    return `${candidate}\\`;
  }
  return candidate;
};

export const App: React.FC = () => {
  // Global Application State
  const [queue, setQueue] = useState<ReservationJob[]>([]);
  const [defaultSettings, setDefaultSettings] = useState<Partial<JobSettings>>({});
  const [systemInfo, setSystemInfo] = useState<SystemInfo>({
    output_root: '',
    is_processing: false,
    current_job_id: null,
    queue_active: false,
    active_job_id: null,
    choices: {},
    labels: {},
    groups: [],
  });

  // Processing & Telemetry State
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [isStopping, setIsStopping] = useState<boolean>(false);
  const [activeJobId, setActiveJobId] = useState<string | null>(null);
  const activeJobIdRef = useRef<string | null>(null);
  useEffect(() => {
    activeJobIdRef.current = activeJobId;
  }, [activeJobId]);
  const [progressPercent, setProgressPercent] = useState<number>(0);
  const [phaseCode, setPhaseCode] = useState<string>('IDLE');
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [bannerError, setBannerError] = useState<string | null>(null);

  // Persistent Dashboard Queue View State (survives navigation)
  const [queueFilterMode, setQueueFilterMode] = useState<QueueFilterMode>('all');
  const [queueSearchQuery, setQueueSearchQuery] = useState<string>('');
  const [selectedQueueIds, setSelectedQueueIds] = useState<string[]>([]);
  const [queueLastAnchorId, setQueueLastAnchorId] = useState<string | null>(null);

  // Colab Remote Execution State
  const [colabConfig, setColabConfig] = useState<ColabConfig>(DEFAULT_COLAB_CONFIG);
  const [isColabModalOpen, setIsColabModalOpen] = useState<boolean>(false);

  // Workspace View State
  const [activeView, setActiveView] = useState<RightViewType>('queue');
  const activeViewRef = useRef<RightViewType>('queue');
  useEffect(() => {
    activeViewRef.current = activeView;
  }, [activeView]);
  const [basicSettingsReturnView, setBasicSettingsReturnView] = useState<'queue' | 'add'>('queue');
  const [selectedJobIdForSettings, setSelectedJobIdForSettings] = useState<string | null>(null);
  const selectedJobForSettings = useMemo(
    () => (selectedJobIdForSettings ? queue.find((j) => j.id === selectedJobIdForSettings) || null : null),
    [queue, selectedJobIdForSettings]
  );

  // Persistent Add Reservation Draft State (survives navigation AND app restart via backend)
  const [addDraft, setAddDraft] = useState<AddReservationDraft>(() => createEmptyAddDraft());
  const draftHydratedRef = useRef<boolean>(false);
  const draftDirtyLocalRef = useRef<boolean>(false);
  const lastSavedDraftJsonRef = useRef<string>(JSON.stringify(EMPTY_WIRE_DRAFT));
  const draftSaveTimerRef = useRef<number | null>(null);

  // Persistent Settings Draft States (survive navigation across views)
  const [basicSettingsDraft, setBasicSettingsDraft] = useState<SettingsDraftState | null>(null);
  const [jobSettingsDrafts, setJobSettingsDrafts] = useState<Record<string, SettingsDraftState>>({});

  const hasUnsavedBasicSettings = Boolean(
    basicSettingsDraft && (basicSettingsDraft.isDirty || basicSettingsDraft.hasIoPathChanges)
  );

  const updateAddDraft = useCallback(
    (updater: AddReservationDraft | ((prev: AddReservationDraft) => AddReservationDraft)) => {
      draftDirtyLocalRef.current = true;
      setAddDraft((prev) => (typeof updater === 'function' ? updater(prev) : updater));
    },
    []
  );

  // Debounced persistence of Add Reservation draft to backend (.reservation_draft.json)
  useEffect(() => {
    if (!draftHydratedRef.current) return;
    const wire = toWireDraft(addDraft);
    const serialized = JSON.stringify(wire);
    if (serialized === lastSavedDraftJsonRef.current) return;

    if (draftSaveTimerRef.current !== null) {
      window.clearTimeout(draftSaveTimerRef.current);
    }
    draftSaveTimerRef.current = window.setTimeout(() => {
      draftSaveTimerRef.current = null;
      const api = getBackendApi();
      if (api && api.save_reservation_draft) {
        api
          .save_reservation_draft(wire)
          .then(() => {
            lastSavedDraftJsonRef.current = serialized;
          })
          .catch((err) => {
            console.warn('Failed to persist reservation draft:', err);
          });
      }
    }, 250);

    return () => {
      if (draftSaveTimerRef.current !== null) {
        window.clearTimeout(draftSaveTimerRef.current);
        draftSaveTimerRef.current = null;
      }
    };
  }, [addDraft]);

  // Prune stale job settings drafts if a job is deleted or no longer editable
  useEffect(() => {
    setJobSettingsDrafts((prev) => {
      const keys = Object.keys(prev);
      if (keys.length === 0) return prev;
      const editableIds = new Set(
        queue.filter((j) => j.state === 'pending' || j.state === 'failed').map((j) => j.id)
      );
      let changed = false;
      const next: Record<string, SettingsDraftState> = {};
      for (const k of keys) {
        if (editableIds.has(k)) {
          next[k] = prev[k];
        } else {
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [queue]);

  // Poll pure in-memory Colab CLI status for header badge (does not extend idle timer)
  useEffect(() => {
    const mode = colabConfig.colab_mode || 'cli_ssh';
    if (colabConfig.execution_target !== 'colab' || mode !== 'cli_ssh') {
      return;
    }
    let cancelled = false;
    const refreshStatus = () => {
      getBackendApi()
        .get_colab_cli_status()
        .then((cliStatus) => {
          if (!cancelled && cliStatus) {
            setColabConfig((prev) => ({
              ...prev,
              cli_status: cliStatus,
              last_health: cliStatus.last_health ?? prev.last_health,
            }));
          }
        })
        .catch(() => {});
    };
    refreshStatus();
    const timer = window.setInterval(refreshStatus, 10000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [colabConfig.execution_target, colabConfig.colab_mode, isProcessing]);

  // Initial Data Fetch (waits for pywebviewready before falling back to dev mock)
  useEffect(() => {
    let cancelled = false;
    const applyInitialPayload = (payload: InitialDataPayload) => {
      if (cancelled || !payload) return;
      setQueue(payload.queue || []);
      setDefaultSettings(payload.settings || {});
      const outputRoot = payload.system?.output_root || '';
      if (payload.system) {
        setSystemInfo(payload.system);
        setIsProcessing(Boolean(payload.system.is_processing || payload.system.queue_active));
        setActiveJobId(payload.system.current_job_id || payload.system.active_job_id || null);
        if (payload.system.colab) {
          setColabConfig({ ...DEFAULT_COLAB_CONFIG, ...payload.system.colab });
        }
      }
      if (!draftDirtyLocalRef.current) {
        const restored = fromWireDraft(payload.reservation_draft, outputRoot);
        lastSavedDraftJsonRef.current = JSON.stringify(toWireDraft(restored));
        draftHydratedRef.current = true;
        setAddDraft(restored);
      } else {
        draftHydratedRef.current = true;
      }
    };

    waitForBackendApi().then((api) => {
      api.get_initial_data().then(applyInitialPayload).catch((err) => {
        console.error('Failed to fetch initial data:', err);
        setBannerError('初期データの読み込みに失敗しました。');
      });
    });

    const handleLateBridgeReady = () => {
      if (isPyWebViewHost()) {
        getBackendApi().get_initial_data().then(applyInitialPayload).catch((err) => {
          console.error('Failed to refresh initial data on pywebviewready:', err);
          setBannerError('初期データの再読み込みに失敗しました。');
        });
      }
    };
    window.addEventListener('pywebviewready', handleLateBridgeReady);

    return () => {
      cancelled = true;
      window.removeEventListener('pywebviewready', handleLateBridgeReady);
    };
  }, []);

  // Prevent browser navigation on external file drop and append dropped videos to draft cleanly
  useEffect(() => {
    const preventNav = (e: DragEvent) => {
      e.preventDefault();
    };
    window.addEventListener('dragover', preventNav);
    window.addEventListener('drop', preventNav);

    const unsubDropped = subscribeToFilesDropped((paths) => {
      if (!paths || paths.length === 0) return;
      const curr = activeViewRef.current;
      if (curr !== 'queue' && curr !== 'add') return;
      updateAddDraft((prev) => ({
        ...prev,
        videos: Array.from(new Set([...prev.videos, ...paths])),
      }));
      setActiveView('add');
    });

    return () => {
      window.removeEventListener('dragover', preventNav);
      window.removeEventListener('drop', preventNav);
      unsubDropped();
    };
  }, [updateAddDraft]);

  // Telemetry Subscriptions (Dual Event Delivery)
  useEffect(() => {
    const unsubProgress = subscribeToJobProgress((jobId, progress, phase) => {
      setActiveJobId(jobId);
      setProgressPercent(progress);
      setPhaseCode(phase);
    });

    const unsubLog = subscribeToJobLogBatch((entries) => {
      const now = Date.now();
      const timeStr = new Date().toLocaleTimeString();
      const mapped: LogEntry[] = entries.map(({ jobId, logLine }, idx) => {
        const isHeading = logLine.trim().startsWith('---');
        const isError = /error|エラー|失敗|traceback/i.test(logLine);
        const isSystem = logLine.trim().startsWith('[');
        return {
          id: `log-${now}-${idx}-${Math.random().toString(36).substring(2, 7)}`,
          jobId,
          text: logLine,
          tag: isHeading ? 'heading' : isError ? 'error' : isSystem ? 'system' : 'default',
          timestamp: timeStr,
        };
      });

      setLogs((prev) => {
        const next = [...prev, ...mapped];
        return next.length > 1000 ? next.slice(-1000) : next;
      });
    });

    const unsubStarted = subscribeToJobStarted((jobId) => {
      setIsProcessing(true);
      setIsStopping(false);
      setActiveJobId(jobId);
      setProgressPercent(0);
      setPhaseCode('STARTING');
    });

    const unsubFinished = subscribeToJobFinished((finishedJobId, returnCode) => {
      if (activeJobIdRef.current && finishedJobId && finishedJobId !== activeJobIdRef.current) {
        return;
      }
      if (returnCode === 0) {
        setProgressPercent(100);
        setPhaseCode('DONE');
      } else {
        setProgressPercent(0);
        setPhaseCode('IDLE');
      }
    });

    const unsubQueueUpdate = subscribeToQueueUpdate((jobs, activeId, queueActive, outputRoot) => {
      setQueue(jobs);
      if (activeId !== undefined) {
        setActiveJobId(activeId);
      }
      if (queueActive !== undefined) {
        setIsProcessing(queueActive);
        if (!queueActive) {
          setIsStopping(false);
        }
      }
      if (outputRoot && outputRoot.trim()) {
        setSystemInfo((prev) =>
          prev.output_root === outputRoot ? prev : { ...prev, output_root: outputRoot }
        );
        setDefaultSettings((prev) =>
          prev.OUTPUT_ROOT === outputRoot ? prev : { ...prev, OUTPUT_ROOT: outputRoot }
        );
      }
    });

    const unsubQueueStatus = subscribeToQueueStatus((isActive, activeId) => {
      setIsProcessing(isActive);
      setActiveJobId(activeId);
      if (!isActive) {
        setIsStopping(false);
      }
    });

    const unsubThumbnail = subscribeToThumbnail((jobId, dataUrl, info) => {
      setQueue((prev) =>
        prev.map((j) => (j.id === jobId ? { ...j, thumbnail: dataUrl, thumbnail_info: info } : j))
      );
    });

    return () => {
      unsubProgress();
      unsubLog();
      unsubStarted();
      unsubFinished();
      unsubQueueUpdate();
      unsubQueueStatus();
      unsubThumbnail();
    };
  }, []);

  // Compute Active Job (the actively inferring job; excludes background local MP4 renders)
  const activeJob = useMemo(() => {
    if (activeJobId) {
      const match = queue.find((j) => j.id === activeJobId && !j.local_rendering);
      if (match) return match;
    }
    const running = queue.find((j) => j.state === 'running' && !j.local_rendering);
    if (running) return running;
    return null;
  }, [queue, activeJobId]);

  const localRenderingJobs = useMemo(
    () => queue.filter((j) => Boolean(j.local_rendering)),
    [queue]
  );

  const inspectedJob = useMemo(() => {
    if (selectedQueueIds.length !== 1) return null;
    return queue.find((j) => j.id === selectedQueueIds[0]) || null;
  }, [queue, selectedQueueIds]);

  const pendingCount = useMemo(
    () => queue.filter((j) => j.state === 'pending').length,
    [queue]
  );
  const failedCount = useMemo(
    () => queue.filter((j) => j.state === 'failed').length,
    [queue]
  );
  const hasPendingJobs = pendingCount > 0;

  // Colab Config & Connection Handlers
  const handleChangeExecutionTarget = async (target: ExecutionTarget) => {
    if (isProcessing || target === colabConfig.execution_target) return;
    const api = getBackendApi();
    setBannerError(null);
    try {
      const res = await api.save_colab_config({ execution_target: target });
      if (res && res.status === 'ok' && res.config) {
        setColabConfig({ ...DEFAULT_COLAB_CONFIG, ...res.config });
        if (target === 'colab') {
          const mode = res.config.colab_mode || 'cli_ssh';
          if (mode === 'manual' && !(res.config.server_url || '').trim()) {
            setIsColabModalOpen(true);
          } else if (mode === 'cli_ssh') {
            api
              .check_colab_cli_prereqs()
              .then((prereqs) => {
                if (prereqs && !prereqs.ok) {
                  setIsColabModalOpen(true);
                }
              })
              .catch(() => {});
          }
        }
      } else if (res?.message) {
        setBannerError(res.message);
      }
    } catch (err) {
      console.error('Failed to change execution target:', err);
      setBannerError('実行先の切り替えに失敗しました。');
    }
  };

  const handleSaveColabConfig = async (
    nextConfig: Partial<ColabConfig>
  ): Promise<{ status: string; config?: ColabConfig; message?: string }> => {
    const api = getBackendApi();
    const res = await api.save_colab_config(nextConfig);
    if (res && res.status === 'ok' && res.config) {
      setColabConfig({ ...DEFAULT_COLAB_CONFIG, ...res.config });
      setBannerError(null);
    }
    return res;
  };

  const handleTestColabConnection = async (
    serverUrl: string,
    apiToken: string
  ): Promise<{ ok: boolean; health?: ColabHealthInfo; error?: string }> => {
    const api = getBackendApi();
    const res = await api.test_colab_connection(serverUrl, apiToken);
    if (res.ok && res.health) {
      setColabConfig((prev) => ({ ...prev, last_health: res.health }));
    }
    return res;
  };

  const handleCliStatusUpdate = (cliStatus: ColabCliStatus) => {
    setColabConfig((prev) => ({
      ...prev,
      cli_status: cliStatus,
      last_health: cliStatus.last_health ?? (cliStatus.state === 'stopped' ? null : prev.last_health),
    }));
  };

  const handleStopColabCli = async () => {
    if (isProcessing) return;
    const api = getBackendApi();
    try {
      const res = await api.stop_colab_cli();
      if (res?.cli_status) {
        handleCliStatusUpdate(res.cli_status);
      }
      if (!res?.ok && res?.error) {
        setBannerError(res.error);
      }
    } catch (err) {
      console.error('Failed to stop Colab CLI runtime:', err);
      setBannerError('Colab ランタイムの停止に失敗しました。');
    }
  };

  // Top Header Start / Cancel Actions
  const handleStartAnalysis = async () => {
    const mode = colabConfig.colab_mode || 'cli_ssh';
    if (
      colabConfig.execution_target === 'colab' &&
      mode === 'manual' &&
      (!colabConfig.server_url.trim() || !colabConfig.api_token.trim())
    ) {
      setBannerError('Google Colab のサーバー URL と API トークンを設定してから解析を開始してください。');
      setIsColabModalOpen(true);
      return;
    }
    const api = getBackendApi();
    setBannerError(null);
    try {
      const res = await api.start_queue_processing();
      if (res && res.status === 'started') {
        setIsProcessing(true);
        setIsStopping(false);
      } else if (res && res.status === 'error') {
        setBannerError(res.message || '解析の開始に失敗しました。');
        if (res.code === 'prereq_missing') {
          setIsColabModalOpen(true);
        }
      }
    } catch (err) {
      console.error('Failed to start analysis queue:', err);
      setBannerError('解析の開始中にエラーが発生しました。');
    }
  };

  const handleCancelAnalysis = async () => {
    const api = getBackendApi();
    setBannerError(null);
    setIsStopping(true);
    try {
      await api.cancel_current_job();
    } catch (err) {
      console.error('Failed to cancel analysis job:', err);
      setIsStopping(false);
      setBannerError('解析の中断要求に失敗しました。');
    }
  };

  // Queue Operations
  const handleDeleteJobs = async (jobIds: string[]) => {
    const api = getBackendApi();
    setBannerError(null);
    try {
      const remaining = await api.remove_jobs(jobIds);
      setQueue(remaining);
    } catch (err) {
      console.error('Failed to remove jobs:', err);
      setBannerError('予約の削除に失敗しました。');
    }
  };

  const handleMoveJob = async (jobId: string, direction: 'up' | 'down') => {
    const api = getBackendApi();
    setBannerError(null);
    try {
      const updated = await api.move_job(jobId, direction);
      setQueue(updated);
    } catch (err) {
      console.error('Failed to move job:', err);
      setBannerError('予約の並び替えに失敗しました。');
    }
  };

  const handleReorderJob = async (jobId: string, targetVisibleIndex: number) => {
    const api = getBackendApi();
    setBannerError(null);
    try {
      const updated = await api.reorder_job(jobId, targetVisibleIndex);
      setQueue(updated);
    } catch (err) {
      console.error('Failed to reorder job:', err);
      setBannerError('ドラッグ＆ドロップでの並び替えに失敗しました。');
    }
  };

  const handleRetryJob = async (jobId: string) => {
    const api = getBackendApi();
    setBannerError(null);
    try {
      const updated = await api.retry_job(jobId);
      setQueue(updated);
    } catch (err) {
      console.error('Failed to retry job:', err);
      setBannerError('再試行の登録に失敗しました。');
    }
  };

  // Navigation Handlers
  const handleOpenAddReservation = (initialVideos?: string[]) => {
    if (initialVideos && initialVideos.length > 0) {
      updateAddDraft((prev) => ({
        ...prev,
        videos: Array.from(new Set([...prev.videos, ...initialVideos])),
      }));
    }
    setActiveView('add');
  };

  const handleOpenBasicSettings = (fromView?: 'queue' | 'add') => {
    const returnTo: 'queue' | 'add' =
      fromView ?? (activeViewRef.current === 'add' ? 'add' : 'queue');
    setBasicSettingsReturnView(returnTo);
    setSelectedJobIdForSettings(null);
    setActiveView('basic_settings');
  };

  const handleOpenJobSettings = (jobId: string) => {
    const found = queue.find((j) => j.id === jobId);
    if (found) {
      setSelectedJobIdForSettings(jobId);
      setActiveView('job_settings');
    }
  };

  const clearAddDraftNow = useCallback(
    (nextParentRoot: string, persistToBackend: boolean) => {
      if (draftSaveTimerRef.current !== null) {
        window.clearTimeout(draftSaveTimerRef.current);
        draftSaveTimerRef.current = null;
      }
      const empty = createEmptyAddDraft(nextParentRoot);
      const serialized = JSON.stringify(EMPTY_WIRE_DRAFT);
      lastSavedDraftJsonRef.current = serialized;
      draftDirtyLocalRef.current = true;
      setAddDraft(empty);
      if (persistToBackend) {
        const api = getBackendApi();
        api?.save_reservation_draft?.(EMPTY_WIRE_DRAFT).catch((err) => {
          console.warn('Failed to clear persisted reservation draft:', err);
        });
      }
    },
    []
  );

  // Explicit Cancel on Add Reservation clears the draft and returns to dashboard
  const handleCancelAddReservation = () => {
    clearAddDraftNow(systemInfo.output_root || '', true);
    setActiveView('queue');
  };

  // Add Reservation Submit Handler
  const handleAddReservationSubmit = async (
    videos: string[],
    outputFolder: string,
    isMulti: boolean
  ): Promise<boolean> => {
    const api = getBackendApi();
    setBannerError(null);
    try {
      const created = await api.add_reservations(
        videos,
        outputFolder,
        isMulti,
        defaultSettings
      );
      if (created && created.length > 0) {
        const rememberedRoot = isMulti
          ? (outputFolder || '').trim() || systemInfo.output_root
          : getParentDirectory(outputFolder) || systemInfo.output_root;
        if (rememberedRoot) {
          setSystemInfo((prev) => ({ ...prev, output_root: rememberedRoot }));
          setDefaultSettings((prev) => ({ ...prev, OUTPUT_ROOT: rememberedRoot }));
        }
        clearAddDraftNow(rememberedRoot || systemInfo.output_root || '', false);
        setActiveView('queue');
        return true;
      }
      setBannerError('予約を追加できませんでした。');
      return false;
    } catch (err) {
      console.error('Failed to add reservations:', err);
      setBannerError('予約の追加に失敗しました。');
      return false;
    }
  };

  // Save Settings Handlers
  const handleSaveDefaultSettings = async (
    settings: Partial<JobSettings>,
    defaultRoot: string
  ): Promise<boolean> => {
    const api = getBackendApi();
    setBannerError(null);
    try {
      const saved = await api.save_default_settings(settings, defaultRoot);
      const resolvedRoot = (saved?.OUTPUT_ROOT as string) || defaultRoot;
      setDefaultSettings(saved);
      setSystemInfo((prev) => ({ ...prev, output_root: resolvedRoot }));
      return true;
    } catch (err) {
      console.error('Failed to save default settings:', err);
      setBannerError('基本設定の保存に失敗しました。');
      return false;
    }
  };

  const handleSaveJobSettings = async (
    jobId: string,
    settings: Partial<JobSettings>,
    resetFailed: boolean,
    destination?: string
  ): Promise<boolean> => {
    const api = getBackendApi();
    setBannerError(null);
    try {
      const updated = await api.update_job_settings(jobId, settings, resetFailed, destination);
      if (updated) {
        setQueue((prev) => prev.map((j) => (j.id === jobId ? updated : j)));
        return true;
      }
      setBannerError('予約設定の更新に失敗しました。');
      return false;
    } catch (err) {
      console.error('Failed to update job settings:', err);
      setBannerError('予約設定の更新に失敗しました。');
      return false;
    }
  };

  const handleSelectDefaultPoseEngine = async (nextEngine: PoseEngineType) => {
    const currentEngine =
      String(defaultSettings.POSE_ENGINE || 'rtmpose').toLowerCase() === 'vitpose'
        ? 'vitpose'
        : 'rtmpose';
    if (nextEngine === currentEngine) return;
    const ok = await handleSaveDefaultSettings(
      { ...defaultSettings, POSE_ENGINE: nextEngine },
      systemInfo.output_root || ''
    );
    if (ok) {
      setBasicSettingsDraft((prev) => {
        if (!prev || !prev.values) return prev;
        if (String(prev.values.POSE_ENGINE || 'rtmpose').toLowerCase() === currentEngine) {
          return {
            ...prev,
            values: { ...prev.values, POSE_ENGINE: nextEngine },
          };
        }
        return prev;
      });
    }
  };

  const handleBasicSettingsDraftChange = useCallback((next: SettingsDraftState) => {
    setBasicSettingsDraft(next);
  }, []);

  const handleDiscardBasicSettingsDraft = useCallback(() => {
    setBasicSettingsDraft((prev) =>
      prev
        ? {
            activeTab: prev.activeTab,
            isDirty: false,
            hasIoPathChanges: false,
          }
        : null
    );
  }, []);

  const handleJobSettingsDraftChange = useCallback((jobId: string, next: SettingsDraftState) => {
    setJobSettingsDrafts((prev) => ({
      ...prev,
      [jobId]: next,
    }));
  }, []);

  const handleDiscardJobSettingsDraft = useCallback((jobId: string) => {
    setJobSettingsDrafts((prev) => {
      if (!(jobId in prev)) return prev;
      const next = { ...prev };
      delete next[jobId];
      return next;
    });
  }, []);

  const headerNode = (
    <TopHeader
      activeView={activeView}
      isProcessing={isProcessing}
      isStopping={isStopping}
      hasPendingJobs={hasPendingJobs}
      executionTarget={colabConfig.execution_target}
      colabConfig={colabConfig}
      addDraftCount={addDraft.videos.length}
      hasUnsavedBasicSettings={hasUnsavedBasicSettings}
      onNavigateQueue={() => setActiveView('queue')}
      onNavigateAdd={() => handleOpenAddReservation()}
      onNavigateBasicSettings={() => handleOpenBasicSettings()}
      onChangeExecutionTarget={handleChangeExecutionTarget}
      onOpenColabModal={() => setIsColabModalOpen(true)}
      onStopColabCli={handleStopColabCli}
      onStart={handleStartAnalysis}
      onCancel={handleCancelAnalysis}
    />
  );

  const bannerNode = bannerError ? (
    <div className="px-4 py-2 bg-[#FEE2E2] border border-black/[0.06] rounded-[10px] flex items-center justify-between text-xs text-[#B91C1C] flex-shrink-0">
      <span>{bannerError}</span>
      <button
        type="button"
        onClick={() => setBannerError(null)}
        className="ml-3 font-semibold text-[#B91C1C] hover:underline cursor-pointer"
      >
        閉じる
      </button>
    </div>
  ) : null;

  const renderSubView = () => {
    switch (activeView) {
      case 'add':
        return (
          <AddReservationView
            draft={addDraft}
            onChangeDraft={updateAddDraft}
            defaultOutputRoot={systemInfo.output_root}
            defaultSettings={defaultSettings}
            hasUnsavedBasicSettings={hasUnsavedBasicSettings}
            onCancel={handleCancelAddReservation}
            onSubmit={handleAddReservationSubmit}
            onOpenBasicSettings={() => handleOpenBasicSettings('add')}
          />
        );
      case 'basic_settings':
        return (
          <SettingsView
            mode="default"
            returnTarget={basicSettingsReturnView}
            draft={basicSettingsDraft}
            onDraftChange={handleBasicSettingsDraftChange}
            onDiscardDraft={handleDiscardBasicSettingsDraft}
            defaultSettings={defaultSettings}
            systemInfo={systemInfo}
            onBack={() => setActiveView(basicSettingsReturnView)}
            onSaveDefault={handleSaveDefaultSettings}
            onSaveJob={handleSaveJobSettings}
          />
        );
      case 'job_settings':
        if (!selectedJobForSettings) return null;
        return (
          <SettingsView
            mode="job"
            job={selectedJobForSettings}
            draft={jobSettingsDrafts[selectedJobForSettings.id] || null}
            onDraftChange={(next) => handleJobSettingsDraftChange(selectedJobForSettings.id, next)}
            onDiscardDraft={() => handleDiscardJobSettingsDraft(selectedJobForSettings.id)}
            defaultSettings={defaultSettings}
            systemInfo={systemInfo}
            onBack={() => setActiveView('queue')}
            onSaveDefault={handleSaveDefaultSettings}
            onSaveJob={handleSaveJobSettings}
          />
        );
      default:
        return null;
    }
  };

  return (
    <>
      <MainLayout header={headerNode} banner={bannerNode}>
        <div
          key={activeView}
          className="flex-1 min-h-0 flex flex-col overflow-hidden view-fade-in"
        >
          {activeView === 'queue' ? (
            <div className="flex-1 min-h-0 grid grid-cols-12 gap-3">
              {/* Left Pane (8 cols): Status/Progress Strip + Optional Local MP4 Export Strip + Queue Card */}
              <div className="col-span-8 min-h-0 flex flex-col gap-3">
                <StatusSummaryStrip
                  pendingCount={pendingCount}
                  failedCount={failedCount}
                  isProcessing={isProcessing}
                  isStopping={isStopping}
                  progressPercent={progressPercent}
                  phaseCode={phaseCode}
                  activeJob={activeJob}
                  inspectedJob={inspectedJob}
                  defaultSettings={defaultSettings}
                  onTogglePoseEngine={handleSelectDefaultPoseEngine}
                  onOpenJobSettings={handleOpenJobSettings}
                />

                <LocalRenderStatusStrip jobs={localRenderingJobs} />

                <section className="flex-1 min-h-0 bg-white rounded-[14px] flex flex-col overflow-hidden">
                  <QueueListView
                    jobs={queue}
                    filterMode={queueFilterMode}
                    onChangeFilterMode={setQueueFilterMode}
                    searchQuery={queueSearchQuery}
                    onChangeSearchQuery={setQueueSearchQuery}
                    selectedIds={selectedQueueIds}
                    onSelectionChange={setSelectedQueueIds}
                    lastAnchorId={queueLastAnchorId}
                    onChangeLastAnchorId={setQueueLastAnchorId}
                    onOpenAddReservation={handleOpenAddReservation}
                    onOpenJobSettings={handleOpenJobSettings}
                    onDeleteJobs={handleDeleteJobs}
                    onMoveJob={handleMoveJob}
                    onReorderJob={handleReorderJob}
                    onRetryJob={handleRetryJob}
                  />
                </section>
              </div>

              {/* Right Pane (4 cols): 16:9 Live Preview Card + Dark #111111 Execution Log Card */}
              <div className="col-span-4 min-h-0 flex flex-col gap-3">
                <VideoPreviewCanvas
                  imageSrc={activeJob?.thumbnail}
                  videoTitle={activeJob?.video_name}
                  metaText={activeJob ? `出力: ${activeJob.output_folder}` : ''}
                  resolutionInfo={activeJob?.thumbnail_info}
                  isIdle={!isProcessing || !activeJob}
                />

                <ExecutionLogBox logs={logs} onClear={() => setLogs([])} />
              </div>
            </div>
          ) : (
            renderSubView()
          )}
        </div>
      </MainLayout>

      <ColabConnectionModal
        isOpen={isColabModalOpen}
        config={colabConfig}
        isProcessing={isProcessing}
        onClose={() => setIsColabModalOpen(false)}
        onTestConnection={handleTestColabConnection}
        onSave={handleSaveColabConfig}
        onCliStatusChange={handleCliStatusUpdate}
      />
    </>
  );
};
export default App;

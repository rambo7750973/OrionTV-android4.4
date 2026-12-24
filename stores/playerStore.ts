import {create} from "zustand";
import Toast from "react-native-toast-message";
import {RefObject} from "react";
import {PlayRecord, PlayRecordManager, PlayerSettingsManager} from "@/services/storage";
import useDetailStore, {episodesSelectorBySource} from "./detailStore";
import Logger from '@/utils/Logger';

const logger = Logger.withTag('PlayerStore');

interface Episode { url: string; title: string; }

interface PlayerState {
  videoRef: RefObject<any> | null;
  currentEpisodeIndex: number;
  episodes: Episode[];
  status: any | null;
  isLoading: boolean;
  showControls: boolean;
  showEpisodeModal: boolean;
  showSourceModal: boolean;
  showSpeedModal: boolean;
  showNextEpisodeOverlay: boolean;
  isSeeking: boolean;
  seekPosition: number;
  progressPosition: number;
  initialPosition: number;
  playbackRate: number;
  introEndTime?: number;
  outroStartTime?: number;
  setVideoRef: (ref: RefObject<any>) => void;
  loadVideo: (options: { source: string; id: string; title: string; episodeIndex: number; position?: number; }) => Promise<void>;
  playEpisode: (index: number) => void;
  togglePlayPause: () => void;
  seek: (duration: number) => void;
  handlePlaybackStatusUpdate: (newStatus: any) => void;
  setLoading: (loading: boolean) => void;
  setShowControls: (show: boolean) => void;
  setShowEpisodeModal: (show: boolean) => void;
  setShowSourceModal: (show: boolean) => void;
  setShowSpeedModal: (show: boolean) => void;
  setShowNextEpisodeOverlay: (show: boolean) => void;
  setPlaybackRate: (rate: number) => void;
  setIntroEndTime: () => void;
  setOutroStartTime: () => void;
  reset: () => void;
  _seekTimeout?: any;
  _isRecordSaveThrottled: boolean;
  _savePlayRecord: (updates?: Partial<PlayRecord>, options?: { immediate?: boolean }) => void;
  handleVideoError: (errorType: 'ssl' | 'network' | 'other', failedUrl: string) => Promise<void>;
}

const usePlayerStore = create<PlayerState>((set, get) => ({
  videoRef: null,
  episodes: [],
  currentEpisodeIndex: -1,
  status: null,
  isLoading: true,
  showControls: false,
  showEpisodeModal: false,
  showSourceModal: false,
  showSpeedModal: false,
  showNextEpisodeOverlay: false,
  isSeeking: false,
  seekPosition: 0,
  progressPosition: 0,
  initialPosition: 0,
  playbackRate: 1.0,
  introEndTime: undefined,
  outroStartTime: undefined,
  _seekTimeout: undefined,
  _isRecordSaveThrottled: false,

  setVideoRef: (ref) => set({ videoRef: ref }),

  loadVideo: async ({ source, id, episodeIndex, position, title }) => {
    let detail = useDetailStore.getState().detail;
    let episodes: string[] = [];
    if (detail && detail.source) {
      episodes = episodesSelectorBySource(detail.source)(useDetailStore.getState());
    } else {
      episodes = episodesSelectorBySource(source)(useDetailStore.getState());
    }
    set({ isLoading: true });
    const needsDetailInit = !detail || !episodes || episodes.length === 0 || detail.title !== title;
    if (needsDetailInit) {
      await useDetailStore.getState().init(title, source, id);
      detail = useDetailStore.getState().detail;
      if (!detail) { set({ isLoading: false }); return; }
      episodes = episodesSelectorBySource(detail.source)(useDetailStore.getState());
      if (!episodes || episodes.length === 0) {
        const detailStoreState = useDetailStore.getState();
        const sourceWithEpisodes = detailStoreState.searchResults.find((r: any) => r.episodes && r.episodes.length > 0);
        if (sourceWithEpisodes) { episodes = sourceWithEpisodes.episodes; detail = sourceWithEpisodes; }
        else { set({ isLoading: false }); return; }
      }
    } else {
      if (detail && detail.source && detail.source !== source) {
        episodes = episodesSelectorBySource(detail.source)(useDetailStore.getState());
        if (!episodes || episodes.length === 0) episodes = episodesSelectorBySource(source)(useDetailStore.getState());
      }
    }
    if (!detail || !episodes || episodes.length === 0) { set({ isLoading: false }); return; }
    try {
      const playRecord = await PlayRecordManager.get(detail!.source, detail!.id.toString());
      const playerSettings = await PlayerSettingsManager.get(detail!.source, detail!.id.toString());
      const initialPositionFromRecord = playRecord?.play_time ? playRecord.play_time * 1000 : 0;
      const savedPlaybackRate = playerSettings?.playbackRate || 1.0;
      const mappedEpisodes = episodes.map((ep, index) => ({ url: ep, title: `第${index + 1} 集` }));
      set({
        isLoading: false,
        currentEpisodeIndex: episodeIndex,
        initialPosition: position || initialPositionFromRecord,
        playbackRate: savedPlaybackRate,
        episodes: mappedEpisodes,
        introEndTime: playRecord?.introEndTime || playerSettings?.introEndTime,
        outroStartTime: playRecord?.outroStartTime || playerSettings?.outroStartTime,
      });
    } catch (error) {
      logger.debug("Failed to load play record", error);
      set({ isLoading: false });
    }
  },

  playEpisode: async (index) => {
    const { episodes, videoRef } = get();
    if (index >= 0 && index < episodes.length) {
      set({ currentEpisodeIndex: index, showNextEpisodeOverlay: false, initialPosition: 0, progressPosition: 0, seekPosition: 0, status: null });
      try { videoRef?.current?.seek?.(0); } catch (error) { logger.debug("Failed to replay video:", error); Toast.show({ type: "error", text1: "播放失败" }); }
    }
  },

  togglePlayPause: async () => {
    const { status } = get();
    if (status?.isLoaded) {
      const next = !status.isPlaying;
      set({ status: { ...status, isPlaying: next } });
    }
  },

  seek: async (duration) => {
    const { status, videoRef } = get();
    if (!status?.isLoaded || !status.durationMillis) return;
    const newPosition = Math.max(0, Math.min(status.positionMillis + duration, status.durationMillis));
    try { videoRef?.current?.seek?.(newPosition / 1000); } catch (error) { logger.debug("Failed to seek video:", error); Toast.show({ type: "error", text1: "快进/快退失败" }); }
    set({ isSeeking: true, seekPosition: newPosition / status.durationMillis });
    if (get()._seekTimeout) clearTimeout(get()._seekTimeout);
    const timeoutId = setTimeout(() => set({ isSeeking: false }), 1000);
    set({ _seekTimeout: timeoutId });
  },

  setIntroEndTime: () => {
    const { status, introEndTime: existingIntroEndTime } = get();
    const detail = useDetailStore.getState().detail;
    if (!status?.isLoaded || !detail) return;
    if (existingIntroEndTime) { set({ introEndTime: undefined }); get()._savePlayRecord({ introEndTime: undefined }, { immediate: true }); Toast.show({ type: "info", text1: "已清除片头时间" }); }
    else { const n = status.positionMillis; set({ introEndTime: n }); get()._savePlayRecord({ introEndTime: n }, { immediate: true }); Toast.show({ type: "success", text1: "设置成功", text2: "片头时间已记录。" }); }
  },

  setOutroStartTime: () => {
    const { status, outroStartTime: existingOutroStartTime } = get();
    const detail = useDetailStore.getState().detail;
    if (!status?.isLoaded || !detail) return;
    if (existingOutroStartTime) { set({ outroStartTime: undefined }); get()._savePlayRecord({ outroStartTime: undefined }, { immediate: true }); Toast.show({ type: "info", text1: "已清除片尾时间" }); }
    else { if (!status.durationMillis) return; const n = status.durationMillis - status.positionMillis; set({ outroStartTime: n }); get()._savePlayRecord({ outroStartTime: n }, { immediate: true }); Toast.show({ type: "success", text1: "设置成功", text2: "片尾时间已记录。" }); }
  },

  _savePlayRecord: (updates = {}, options = {}) => {
    const { immediate = false } = options as any;
    if (!immediate) {
      if (get()._isRecordSaveThrottled) return;
      set({ _isRecordSaveThrottled: true });
      setTimeout(() => { set({ _isRecordSaveThrottled: false }); }, 10000);
    }
    const { detail } = useDetailStore.getState();
    const { currentEpisodeIndex, episodes, status, introEndTime, outroStartTime } = get();
    if (detail && status?.isLoaded) {
      const existingRecord = { introEndTime, outroStartTime };
      PlayRecordManager.save(detail.source, detail.id.toString(), {
        title: detail.title,
        cover: detail.poster || "",
        index: currentEpisodeIndex + 1,
        total_episodes: episodes.length,
        play_time: Math.floor((status.positionMillis || 0) / 1000),
        total_time: status.durationMillis ? Math.floor(status.durationMillis / 1000) : 0,
        source_name: detail.source_name,
        year: detail.year || "",
        ...existingRecord,
        ...updates,
      });
    }
  },

  handlePlaybackStatusUpdate: (newStatus) => {
    if (!newStatus || !newStatus.isLoaded) { set({ status: newStatus }); return; }
    const { currentEpisodeIndex, episodes, outroStartTime, playEpisode } = get();
    const detail = useDetailStore.getState().detail;
    if (outroStartTime && newStatus.durationMillis && newStatus.positionMillis >= newStatus.durationMillis - outroStartTime) {
      if (currentEpisodeIndex < episodes.length - 1) { playEpisode(currentEpisodeIndex + 1); return; }
    }
    if (detail && newStatus.durationMillis) {
      get()._savePlayRecord();
      const isNearEnd = newStatus.positionMillis / newStatus.durationMillis > 0.95;
      if (isNearEnd && currentEpisodeIndex < episodes.length - 1 && !outroStartTime) set({ showNextEpisodeOverlay: true });
      else set({ showNextEpisodeOverlay: false });
    }
    if (newStatus.didJustFinish) {
      if (currentEpisodeIndex < episodes.length - 1) playEpisode(currentEpisodeIndex + 1);
    }
    const progressPosition = newStatus.durationMillis ? newStatus.positionMillis / newStatus.durationMillis : 0;
    set({ status: newStatus, progressPosition });
  },

  setLoading: (loading) => set({ isLoading: loading }),
  setShowControls: (show) => set({ showControls: show }),
  setShowEpisodeModal: (show) => set({ showEpisodeModal: show }),
  setShowSourceModal: (show) => set({ showSourceModal: show }),
  setShowSpeedModal: (show) => set({ showSpeedModal: show }),
  setShowNextEpisodeOverlay: (show) => set({ showNextEpisodeOverlay: show }),

  setPlaybackRate: async (rate) => {
    const detail = useDetailStore.getState().detail;
    set({ playbackRate: rate });
    if (detail) { try { await PlayerSettingsManager.save(detail.source, detail.id.toString(), { playbackRate: rate }); } catch (e) { logger.debug('save rate failed', e); } }
  },

  reset: () => {
    set({ episodes: [], currentEpisodeIndex: 0, status: null, isLoading: true, showControls: false, showEpisodeModal: false, showSourceModal: false, showSpeedModal: false, showNextEpisodeOverlay: false, initialPosition: 0, playbackRate: 1.0, introEndTime: undefined, outroStartTime: undefined });
  },

  handleVideoError: async (_errorType: 'ssl' | 'network' | 'other', failedUrl: string) => {
    const detailStoreState = useDetailStore.getState();
    const { detail } = detailStoreState;
    const { currentEpisodeIndex } = get();
    if (!detail) { set({ isLoading: false }); return; }
    const currentSource = detail.source;
    useDetailStore.getState().markSourceAsFailed(currentSource, failedUrl.substring(0, 100));
    const fallbackSource = useDetailStore.getState().getNextAvailableSource(currentSource, currentEpisodeIndex);
    if (!fallbackSource) { Toast.show({ type: "error", text1: "播放失败", text2: "所有播放源都不可用，请稍后重试" }); set({ isLoading: false }); return; }
    try {
      await useDetailStore.getState().setDetail(fallbackSource);
      const newEpisodes = fallbackSource.episodes || [];
      if (newEpisodes.length > currentEpisodeIndex) {
        const mappedEpisodes = newEpisodes.map((ep, index) => ({ url: ep, title: `第${index + 1} 集` }));
        set({ episodes: mappedEpisodes, isLoading: false });
        Toast.show({ type: "success", text1: "已切换播放源", text2: `正在使用 ${fallbackSource.source_name}` });
      } else { set({ isLoading: false }); }
    } catch (error) { logger.error('fallback failed', error); set({ isLoading: false }); }
  },
}));

export default usePlayerStore;

export const selectCurrentEpisode = (state: PlayerState) => {
  if (state.episodes && Array.isArray(state.episodes) && state.episodes.length > 0 && state.currentEpisodeIndex >= 0 && state.currentEpisodeIndex < state.episodes.length) {
    const episode = state.episodes[state.currentEpisodeIndex];
    if (episode && episode.url && episode.url.trim() !== "") return episode;
  }
  return undefined;
};

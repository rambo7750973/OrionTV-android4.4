import {useCallback, RefObject, useMemo} from 'react';
import Video from 'react-native-video';
import Toast from 'react-native-toast-message';
import usePlayerStore from '@/stores/playerStore';

interface UseVideoHandlersProps {
  videoRef: RefObject<any>;
  currentEpisode: { url: string; title: string } | undefined;
  initialPosition: number;
  introEndTime?: number;
  playbackRate: number;
  handlePlaybackStatusUpdate: (status: any) => void;
  deviceType: string;
  detail?: { poster?: string };
}

export const useVideoHandlers = ({
  videoRef,
  currentEpisode,
  initialPosition,
  introEndTime,
  playbackRate,
  handlePlaybackStatusUpdate,
  deviceType,
  detail,
}: UseVideoHandlersProps) => {
  const onLoad = useCallback((meta: any) => {
    const duration = (meta?.duration || 0) * 1000;
    const jumpPosition = (initialPosition || introEndTime || 0);
    if (jumpPosition > 0 && videoRef.current?.seek) {
      videoRef.current.seek(jumpPosition / 1000);
    }
    usePlayerStore.setState({ isLoading: false });
    handlePlaybackStatusUpdate({ isLoaded: true, isPlaying: true, positionMillis: jumpPosition, durationMillis: duration });
  }, [videoRef, initialPosition, introEndTime, handlePlaybackStatusUpdate]);

  const onLoadStart = useCallback(() => {
    if (!currentEpisode?.url) return;
    usePlayerStore.setState({ isLoading: true });
  }, [currentEpisode?.url]);

  const onError = useCallback((error: any) => {
    if (!currentEpisode?.url) return;
    const errorString = error?.error?.errorString || error?.error?.toString?.() || JSON.stringify(error || {});
    const isSSLError = errorString.includes('SSL') || errorString.includes('CertPath') || errorString.includes('Trust anchor');
    const isNetworkError = errorString.includes('HttpDataSource') || errorString.includes('IOException') || errorString.includes('timeout') || errorString.includes('ECONN');
    if (isSSLError) {
      Toast.show({ type: 'error', text1: 'SSL证书错误，正在尝试其他播放源...' });
      usePlayerStore.getState().handleVideoError('ssl', currentEpisode.url);
    } else if (isNetworkError) {
      Toast.show({ type: 'error', text1: '网络连接失败，正在尝试其他播放源...' });
      usePlayerStore.getState().handleVideoError('network', currentEpisode.url);
    } else {
      Toast.show({ type: 'error', text1: '视频播放失败，正在尝试其他播放源...' });
      usePlayerStore.getState().handleVideoError('other', currentEpisode.url);
    }
  }, [currentEpisode?.url]);

  const onProgress = useCallback((p: any) => {
    const positionMillis = (p.currentTime || 0) * 1000;
    const durationMillis = (p.seekableDuration || 0) * 1000;
    const prev = usePlayerStore.getState().status;
    const isPlaying = prev?.isLoaded ? (prev.isPlaying !== false) : true;
    handlePlaybackStatusUpdate({ isLoaded: true, isPlaying, isBuffering: false, positionMillis, durationMillis, didJustFinish: false });
  }, [handlePlaybackStatusUpdate]);

  const onEnd = useCallback(() => {
    const prev = usePlayerStore.getState().status;
    handlePlaybackStatusUpdate({ isLoaded: true, isPlaying: false, didJustFinish: true, positionMillis: prev?.durationMillis || 0, durationMillis: prev?.durationMillis || 0 });
  }, [handlePlaybackStatusUpdate]);

  const videoProps = useMemo(() => ({
    source: { uri: currentEpisode?.url || '' },
    poster: detail?.poster ?? undefined,
    resizeMode: 'contain' as const,
    rate: playbackRate,
    onLoad,
    onLoadStart,
    onError,
    onProgress,
    onEnd,
    controls: deviceType !== 'tv',
    paused: false,
    ignoreSilentSwitch: 'ignore' as const,
    progressUpdateInterval: 1000,
  }), [currentEpisode?.url, detail?.poster, playbackRate, onLoad, onLoadStart, onError, onProgress, onEnd, deviceType]);

  return { onLoad, onLoadStart, onError, onProgress, videoProps };
};

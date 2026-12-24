import React, { useEffect, useRef, useCallback, memo, useMemo } from "react";
import { StyleSheet, TouchableOpacity, BackHandler, AppState, AppStateStatus, View } from "react-native";
import { useLocalSearchParams, useRouter } from '@/hooks/useCompatRouter';
import Video from 'react-native-video';
const useKeepAwake = () => {};
import { ThemedView } from "@/components/ThemedView";
import { PlayerControls } from "@/components/PlayerControls";
import { EpisodeSelectionModal } from "@/components/EpisodeSelectionModal";
import { SourceSelectionModal } from "@/components/SourceSelectionModal";
import { SpeedSelectionModal } from "@/components/SpeedSelectionModal";
import { SeekingBar } from "@/components/SeekingBar";
import VideoLoadingAnimation from "@/components/VideoLoadingAnimation";
import useDetailStore from "@/stores/detailStore";
import { useTVRemoteHandler } from "@/hooks/useTVRemoteHandler";
import Toast from "react-native-toast-message";
import usePlayerStore, { selectCurrentEpisode } from "@/stores/playerStore";
import { useResponsiveLayout } from "@/hooks/useResponsiveLayout";
import { useVideoHandlers } from "@/hooks/useVideoHandlers";

const LoadingContainer = memo(({ style }: { style: any }) => (
  <View style={style}><VideoLoadingAnimation showProgressBar /></View>
));
LoadingContainer.displayName = "LoadingContainer";

const createResponsiveStyles = (deviceType: string) => {
  const isMobile = deviceType === "mobile";
  const isTablet = deviceType === "tablet";
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: "black", ...(isMobile || isTablet ? { paddingTop: 0 } : {}) },
    videoContainer: { ...StyleSheet.absoluteFillObject, ...(isMobile || isTablet ? { zIndex: 1 } : {}) },
    videoPlayer: { ...StyleSheet.absoluteFillObject },
    loadingContainer: { ...StyleSheet.absoluteFillObject, backgroundColor: "rgba(0, 0, 0, 0.8)", justifyContent: "center", alignItems: "center", zIndex: 10 },
  });
};

export default function PlayScreen() {
  const videoRef = useRef<any>(null);
  const router = useRouter();
  useKeepAwake();
  const { deviceType } = useResponsiveLayout();
  const { episodeIndex: episodeIndexStr, position: positionStr, source: sourceStr, id: videoId, title: videoTitle } = useLocalSearchParams() as any;
  const episodeIndex = parseInt(episodeIndexStr || "0", 10);
  const position = positionStr ? parseInt(positionStr, 10) : undefined;
  const { detail } = useDetailStore();
  const source = sourceStr || detail?.source;
  const id = videoId || detail?.id?.toString();
  const title = videoTitle || detail?.title;
  const { isLoading, showControls, initialPosition, introEndTime, playbackRate, status, setVideoRef, handlePlaybackStatusUpdate, setShowControls, reset, loadVideo } = usePlayerStore();
  const currentEpisode = usePlayerStore(selectCurrentEpisode);
  const { videoProps } = useVideoHandlers({ videoRef, currentEpisode, initialPosition, introEndTime, playbackRate, handlePlaybackStatusUpdate, deviceType, detail: detail || undefined });
  const tvRemoteHandler = useTVRemoteHandler();
  const dynamicStyles = useMemo(() => createResponsiveStyles(deviceType), [deviceType]);

  useEffect(() => {
    setVideoRef(videoRef);
    if (source && id && title) loadVideo({ source, id, episodeIndex, position, title });
    return () => { reset(); };
  }, [episodeIndex, source, position, setVideoRef, reset, loadVideo, id, title]);

  const onScreenPress = useCallback(() => {
    if (deviceType === "tv") tvRemoteHandler.onScreenPress();
    else setShowControls(!showControls);
  }, [deviceType, tvRemoteHandler, setShowControls, showControls]);

  useEffect(() => {
    const handleAppStateChange = (nextAppState: AppStateStatus) => {
      if (nextAppState === "background" || nextAppState === "inactive") {
        setShowControls(false);
      }
    };
    const subscription = AppState.addEventListener("change", handleAppStateChange);
    return () => { subscription.remove(); };
  }, [setShowControls]);

  useEffect(() => {
    const backAction = () => { if (showControls) { setShowControls(false); return true; } router.back(); return true; };
    const backHandler = BackHandler.addEventListener("hardwareBackPress", backAction);
    return () => backHandler.remove();
  }, [showControls, setShowControls, router]);

  useEffect(() => {
    let timeoutId: any = null;
    if (isLoading) {
      timeoutId = setTimeout(() => {
        if (usePlayerStore.getState().isLoading) { usePlayerStore.setState({ isLoading: false }); Toast.show({ type: "error", text1: "播放超时，请重试" }); }
      }, 60000);
    }
    return () => { if (timeoutId) clearTimeout(timeoutId); };
  }, [isLoading]);

  if (!detail) return <VideoLoadingAnimation showProgressBar />;

  const paused = status?.isLoaded ? !status.isPlaying : false;

  return (
    <ThemedView focusable style={dynamicStyles.container}>
      <TouchableOpacity activeOpacity={1} style={dynamicStyles.videoContainer} onPress={onScreenPress} disabled={deviceType !== "tv" && showControls}>
        {currentEpisode?.url ? (
          <Video ref={videoRef} style={dynamicStyles.videoPlayer} {...videoProps} paused={paused} />
        ) : (
          <LoadingContainer style={dynamicStyles.loadingContainer} />
        )}

        {showControls && deviceType === "tv" && (
          <PlayerControls showControls={showControls} setShowControls={setShowControls} />
        )}

        <SeekingBar />

        {currentEpisode?.url && isLoading && (
          <View style={dynamicStyles.loadingContainer}>
            <VideoLoadingAnimation showProgressBar />
          </View>
        )}
      </TouchableOpacity>

      <EpisodeSelectionModal />
      <SourceSelectionModal />
      <SpeedSelectionModal />
    </ThemedView>
  );
}

import React from "react";
import { View, StyleSheet, Text, ActivityIndicator } from "react-native";
import Video from "react-native-video";

interface LivePlayerProps {
  streamUrl: string | null;
  channelTitle?: string | null;
  onPlaybackStatusUpdate: (status: any) => void;
}

const PLAYBACK_TIMEOUT = 15000;

export default function LivePlayer({ streamUrl, channelTitle, onPlaybackStatusUpdate }: LivePlayerProps) {
  const [isLoading, setIsLoading] = React.useState(false);
  const [isTimeout, setIsTimeout] = React.useState(false);
  const timeoutRef = React.useRef<any>(null);

  React.useEffect(() => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    if (streamUrl) {
      setIsLoading(true);
      setIsTimeout(false);
      timeoutRef.current = setTimeout(() => { setIsTimeout(true); setIsLoading(false); }, PLAYBACK_TIMEOUT);
    } else {
      setIsLoading(false); setIsTimeout(false);
    }
    return () => { if (timeoutRef.current) clearTimeout(timeoutRef.current); };
  }, [streamUrl]);

  if (!streamUrl) return <View style={styles.container}><Text style={styles.messageText}>按向下键选择频道</Text></View>;
  if (isTimeout) return <View style={styles.container}><Text style={styles.messageText}>加载失败，请重试</Text></View>;

  return (
    <View style={styles.container}>
      <Video
        style={styles.video}
        source={{ uri: streamUrl }}
        resizeMode="contain"
        paused={false}
        onLoad={() => { setIsLoading(false); if (timeoutRef.current) clearTimeout(timeoutRef.current); onPlaybackStatusUpdate({isLoaded:true,isPlaying:true}); }}
        onBuffer={({isBuffering}: any) => setIsLoading(!!isBuffering)}
        onError={() => { setIsTimeout(true); setIsLoading(false); onPlaybackStatusUpdate({isLoaded:false,error:true}); }}
        onProgress={(p:any) => onPlaybackStatusUpdate({isLoaded:true,isPlaying:true,positionMillis:p.currentTime*1000,durationMillis:(p.seekableDuration||0)*1000})}
      />
      {isLoading && <View style={styles.loadingOverlay}><ActivityIndicator size="large" color="#fff" /><Text style={styles.messageText}>加载中...</Text></View>}
      {channelTitle && !isLoading && !isTimeout && <View style={styles.overlay}><Text style={styles.title}>{channelTitle}</Text></View>}
    </View>
  );
}
const styles = StyleSheet.create({
  container:{flex:1,justifyContent:"center",alignItems:"center",backgroundColor:"#000"},
  video:{position:'absolute',top:0,left:0,bottom:0,right:0},
  overlay:{position:"absolute",top:20,left:20,backgroundColor:"rgba(0,0,0,0.5)",padding:10,borderRadius:5},
  title:{color:"#fff",fontSize:18},
  messageText:{color:"#fff",fontSize:16,marginTop:10},
  loadingOverlay:{...StyleSheet.absoluteFillObject,justifyContent:"center",alignItems:"center",backgroundColor:"rgba(0,0,0,0.5)"},
});

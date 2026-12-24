import React, { useState, useEffect, useCallback, useRef, forwardRef } from "react";
import { View, Text, Image, StyleSheet, TouchableOpacity, Alert, Animated } from "react-native";
import { useRouter } from '@/hooks/useCompatRouter';
import { Star, Play } from "lucide-react-native";
import { PlayRecordManager } from "@/services/storage";
import { API } from "@/services/api";
import { ThemedText } from "@/components/ThemedText";
import { Colors } from "@/constants/Colors";
import { useResponsiveLayout } from "@/hooks/useResponsiveLayout";
import { DeviceUtils } from "@/utils/DeviceUtils";
import Logger from '@/utils/Logger';

const logger = Logger.withTag('ResponsiveVideoCard');

interface VideoCardProps extends React.ComponentProps<typeof TouchableOpacity> {
  id: string;
  source: string;
  title: string;
  poster: string;
  year?: string;
  rate?: string;
  sourceName?: string;
  progress?: number; // 鎾斁杩涘害锛?-1涔嬮棿鐨勫皬鏁?
  playTime?: number; // 鎾斁鏃堕棿 in ms
  episodeIndex?: number; // 鍓ч泦绱㈠紩
  totalEpisodes?: number; // 鎬婚泦鏁?
  onFocus?: () => void;
  onRecordDeleted?: () => void; // 娣诲姞鍥炶皟灞炴€?
  api: API;
}

const ResponsiveVideoCard = forwardRef<View, VideoCardProps>(
  (
    {
      id,
      source,
      title,
      poster,
      year,
      rate,
      sourceName,
      progress,
      episodeIndex,
      onFocus,
      onRecordDeleted,
      api,
      playTime = 0,
    }: VideoCardProps,
    ref
  ) => {
    const router = useRouter();
    const [isFocused, setIsFocused] = useState(false);
    const [fadeAnim] = useState(new Animated.Value(0));
    const responsiveConfig = useResponsiveLayout();

    const longPressTriggered = useRef(false);
    const scale = useRef(new Animated.Value(1)).current;

    const animatedStyle = {
      transform: [{ scale }],
    };

    const handlePress = () => {
      if (longPressTriggered.current) {
        longPressTriggered.current = false;
        return;
      }
      // 濡傛灉鏈夋挱鏀捐繘搴︼紝鐩存帴杞埌鎾斁椤甸潰
      if (progress !== undefined && episodeIndex !== undefined) {
        router.push({
          pathname: "/play",
          params: { source, id, episodeIndex: episodeIndex - 1, title, position: playTime * 1000 },
        });
      } else {
        router.push({
          pathname: "/detail",
          params: { source, q: title },
        });
      }
    };

    const handleFocus = useCallback(() => {
      // Only apply focus scaling for TV devices
      if (responsiveConfig.deviceType === 'tv') {
        setIsFocused(true);
        Animated.spring(scale, {
          toValue: 1.05,
          damping: 15,
          stiffness: 200,
          useNativeDriver: true,
        }).start();
      }
      onFocus?.();
    }, [scale, onFocus, responsiveConfig.deviceType]);

    const handleBlur = useCallback(() => {
      if (responsiveConfig.deviceType === 'tv') {
        setIsFocused(false);
        Animated.spring(scale, {
          toValue: 1.0,
          useNativeDriver: true,
        }).start();
      }
    }, [scale, responsiveConfig.deviceType]);

    useEffect(() => {
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: DeviceUtils.getAnimationDuration(400),
        delay: Math.random() * 200, // 闅忔満寤惰繜鍒涘缓浜ら敊鏁堟灉
        useNativeDriver: true,
      }).start();
    }, [fadeAnim]);

    const handleLongPress = () => {
      // Only allow long press for items with progress (play records)
      if (progress === undefined) return;

      longPressTriggered.current = true;

      // Show confirmation dialog to delete play record
      Alert.alert("鍒犻櫎瑙傜湅璁板綍", `纭畾瑕佸垹闄?${title}"鐨勮鐪嬭褰曞悧锛焋, [
        {
          text: "鍙栨秷",
          style: "cancel",
        },
        {
          text: "鍒犻櫎",
          style: "destructive",
          onPress: async () => {
            try {
              // Delete from local storage
              await PlayRecordManager.remove(source, id);

              // Call the onRecordDeleted callback
              if (onRecordDeleted) {
                onRecordDeleted();
              }
              // 濡傛灉娌℃湁鍥炶皟鍑芥暟锛屽垯浣跨敤瀵艰埅鍒锋柊浣滀负澶囬€夋柟妗?
              else if (router.canGoBack()) {
                router.replace("/");
              }
            } catch (error) {
              logger.info("Failed to delete play record:", error);
              Alert.alert("閿欒", "鍒犻櫎瑙傜湅璁板綍澶辫触锛岃閲嶈瘯");
            }
          },
        },
      ]);
    };

    // 鏄惁鏄户缁鐪嬬殑瑙嗛
    const isContinueWatching = progress !== undefined && progress > 0 && progress < 1;

    // Dynamic styles based on device type
    const cardWidth = responsiveConfig.cardWidth;
    const cardHeight = responsiveConfig.cardHeight;

    const dynamicStyles = StyleSheet.create({
      wrapper: {
        marginHorizontal: responsiveConfig.spacing / 2,
      },
      card: {
        width: cardWidth,
        height: cardHeight,
        borderRadius: responsiveConfig.deviceType === 'mobile' ? 8 : responsiveConfig.deviceType === 'tablet' ? 10 : 8,
        backgroundColor: "#222",
        overflow: "hidden",
      },
      infoContainer: {
        width: cardWidth,
        marginTop: responsiveConfig.spacing / 2,
        alignItems: "flex-start",
        marginBottom: responsiveConfig.spacing,
        paddingHorizontal: 4,
      },
      overlay: {
        ...StyleSheet.absoluteFillObject,
        backgroundColor: "rgba(0,0,0,0.3)",
        borderColor: Colors.dark.primary,
        borderWidth: responsiveConfig.deviceType === 'tv' ? 2 : 0,
        borderRadius: responsiveConfig.deviceType === 'mobile' ? 8 : responsiveConfig.deviceType === 'tablet' ? 10 : 8,
        justifyContent: "center",
        alignItems: "center",
      },
      continueWatchingBadge: {
        flexDirection: "row",
        alignItems: "center",
        backgroundColor: Colors.dark.primary,
        paddingHorizontal: responsiveConfig.deviceType === 'mobile' ? 8 : 10,
        paddingVertical: responsiveConfig.deviceType === 'mobile' ? 4 : 5,
        borderRadius: 5,
      },
      continueWatchingText: {
        color: "white",
        marginLeft: 5,
        fontSize: responsiveConfig.deviceType === 'mobile' ? 10 : 12,
        fontWeight: "bold",
      },
    });

    return (
      <Animated.View style={[dynamicStyles.wrapper, animatedStyle, { opacity: fadeAnim }]}>
        <TouchableOpacity
          onPress={handlePress}
          onLongPress={handleLongPress}
          onFocus={handleFocus}
          onBlur={handleBlur}
          style={styles.pressable}
          activeOpacity={responsiveConfig.deviceType === 'tv' ? 1 : 0.8}
          delayLongPress={responsiveConfig.deviceType === 'mobile' ? 500 : 1000}
        >
          <View style={dynamicStyles.card}>
            <Image source={{ uri: api.getImageProxyUrl(poster) }} style={styles.poster} />
            {(isFocused && responsiveConfig.deviceType === 'tv') && (
              <View style={dynamicStyles.overlay}>
                {isContinueWatching && (
                  <View style={dynamicStyles.continueWatchingBadge}>
                    <Play size={responsiveConfig.deviceType === 'tv' ? 16 : 12} color="#ffffff" fill="#ffffff" />
                    <ThemedText style={dynamicStyles.continueWatchingText}>缁х画瑙傜湅</ThemedText>
                  </View>
                )}
              </View>
            )}

            {/* 杩涘害鏉?*/}
            {isContinueWatching && (
              <View style={styles.progressContainer}>
                <View style={[styles.progressBar, { width: `${(progress || 0) * 100}%` }]} />
              </View>
            )}

            {rate && (
              <View style={[styles.ratingContainer, { 
                top: responsiveConfig.spacing / 2,
                right: responsiveConfig.spacing / 2 
              }]}>
                <Star size={responsiveConfig.deviceType === 'mobile' ? 10 : 12} color="#FFD700" fill="#FFD700" />
                <ThemedText style={[styles.ratingText, { 
                  fontSize: responsiveConfig.deviceType === 'mobile' ? 10 : 12 
                }]}>{rate}</ThemedText>
              </View>
            )}
            {year && (
              <View style={[styles.yearBadge, { 
                top: responsiveConfig.spacing / 2,
                right: responsiveConfig.spacing / 2 
              }]}>
                <Text style={[styles.badgeText, { 
                  fontSize: responsiveConfig.deviceType === 'mobile' ? 10 : 12 
                }]}>{year}</Text>
              </View>
            )}
            {sourceName && (
              <View style={[styles.sourceNameBadge, { 
                top: responsiveConfig.spacing / 2,
                left: responsiveConfig.spacing / 2 
              }]}>
                <Text style={[styles.badgeText, { 
                  fontSize: responsiveConfig.deviceType === 'mobile' ? 10 : 12 
                }]}>{sourceName}</Text>
              </View>
            )}
          </View>
          <View style={dynamicStyles.infoContainer}>
            <ThemedText 
              numberOfLines={responsiveConfig.deviceType === 'mobile' ? 2 : 1}
              style={{ 
                fontSize: responsiveConfig.deviceType === 'mobile' ? 14 : 16,
                lineHeight: responsiveConfig.deviceType === 'mobile' ? 18 : 20,
              }}
            >
              {title}
            </ThemedText>
            {isContinueWatching && (
              <View style={styles.infoRow}>
                <ThemedText style={[styles.continueLabel, { 
                  fontSize: responsiveConfig.deviceType === 'mobile' ? 10 : 12 
                }]}>
                  绗瑊episodeIndex! + 1}闆?宸茶鐪?{Math.round((progress || 0) * 100)}%
                </ThemedText>
              </View>
            )}
          </View>
        </TouchableOpacity>
      </Animated.View>
    );
  }
);

ResponsiveVideoCard.displayName = "ResponsiveVideoCard";

export default ResponsiveVideoCard;

const styles = StyleSheet.create({
  pressable: {
    alignItems: "center",
  },
  poster: {
    width: "100%",
    height: "100%",
  },
  buttonRow: {
    position: "absolute",
    top: 8,
    left: 8,
    flexDirection: "row",
    gap: 8,
  },
  iconButton: {
    padding: 4,
  },
  favButton: {
    position: "absolute",
    top: 8,
    left: 8,
  },
  ratingContainer: {
    position: "absolute",
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(0, 0, 0, 0.7)",
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 3,
  },
  ratingText: {
    color: "#FFD700",
    fontWeight: "bold",
    marginLeft: 4,
  },
  infoRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    width: "100%",
  },
  title: {
    color: "white",
    fontSize: 16,
    fontWeight: "bold",
    textAlign: "center",
  },
  yearBadge: {
    position: "absolute",
    backgroundColor: "rgba(0, 0, 0, 0.7)",
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 3,
  },
  sourceNameBadge: {
    position: "absolute",
    backgroundColor: "rgba(0, 0, 0, 0.7)",
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 3,
  },
  badgeText: {
    color: "white",
    fontWeight: "bold",
  },
  progressContainer: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    height: 4,
    backgroundColor: "rgba(0, 0, 0, 0.8)",
  },
  progressBar: {
    height: 4,
    backgroundColor: Colors.dark.primary,
  },
  continueLabel: {
    color: Colors.dark.primary,
  },
});

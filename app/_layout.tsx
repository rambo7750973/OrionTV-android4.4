import React, {useEffect} from "react";
import {Platform, View, StyleSheet} from "react-native";
import Toast from "react-native-toast-message";
import {SafeAreaProvider} from "react-native-safe-area-context";
import {useSettingsStore} from "@/stores/settingsStore";
import {useRemoteControlStore} from "@/stores/remoteControlStore";
import LoginModal from "@/components/LoginModal";
import useAuthStore from "@/stores/authStore";
import {useUpdateStore, initUpdateStore} from "@/stores/updateStore";
import {UpdateModal} from "@/components/UpdateModal";
import {UPDATE_CONFIG} from "@/constants/UpdateConfig";
import {useResponsiveLayout} from "@/hooks/useResponsiveLayout";

// Legacy compatibility file (expo-router no longer used). Main entry is App.tsx.
export default function RootLayout() {
  const {loadSettings, remoteInputEnabled, apiBaseUrl} = useSettingsStore();
  const {startServer, stopServer} = useRemoteControlStore();
  const {checkLoginStatus} = useAuthStore();
  const {checkForUpdate, lastCheckTime} = useUpdateStore();
  const responsiveConfig = useResponsiveLayout();

  useEffect(() => { loadSettings(); initUpdateStore(); }, [loadSettings]);
  useEffect(() => { if (apiBaseUrl) checkLoginStatus(apiBaseUrl); }, [apiBaseUrl, checkLoginStatus]);
  useEffect(() => {
    if (UPDATE_CONFIG.AUTO_CHECK && Platform.OS === 'android') {
      const shouldCheck = Date.now() - lastCheckTime > UPDATE_CONFIG.CHECK_INTERVAL;
      if (shouldCheck) checkForUpdate(true);
    }
  }, [lastCheckTime, checkForUpdate]);
  useEffect(() => {
    if (remoteInputEnabled && responsiveConfig.deviceType !== "mobile") startServer();
    else stopServer();
  }, [remoteInputEnabled, startServer, stopServer, responsiveConfig.deviceType]);

  return (
    <SafeAreaProvider>
      <View style={styles.container} />
      <Toast ref={(ref: any) => (Toast as any).setRef?.(ref)} />
      <LoginModal />
      <UpdateModal />
    </SafeAreaProvider>
  );
}
const styles = StyleSheet.create({ container: { flex: 1 } });

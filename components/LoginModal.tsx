import React, { useState, useRef, useEffect } from "react";
import { Modal, View, TextInput, StyleSheet, ActivityIndicator, Alert, Keyboard, InteractionManager } from "react-native";
import { usePathname } from '@/hooks/useCompatRouter';
import Toast from "react-native-toast-message";
import useAuthStore from "@/stores/authStore";
import { useSettingsStore } from "@/stores/settingsStore";
import useHomeStore from "@/stores/homeStore";
import { api } from "@/services/api";
import { LoginCredentialsManager } from "@/services/storage";
import { ThemedView } from "./ThemedView";
import { ThemedText } from "./ThemedText";
import { StyledButton } from "./StyledButton";

const LoginModal = () => {
  const { isLoginModalVisible, hideLoginModal, checkLoginStatus } = useAuthStore();
  const { serverConfig, apiBaseUrl } = useSettingsStore();
  const { refreshPlayRecords } = useHomeStore();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const usernameInputRef = useRef<TextInput>(null);
  const passwordInputRef = useRef<TextInput>(null);
  const pathname = usePathname();
  const isSettingsPage = pathname.includes("settings");

  const [isModalReady, setIsModalReady] = useState(false);

  // Load saved credentials when modal opens
  useEffect(() => {
    if (isLoginModalVisible && !isSettingsPage) {
            // 鍏堢‘淇濋敭鐩樼姸鎬佹竻鐞?
      Keyboard.dismiss();

      const loadCredentials = async () => {
        const savedCredentials = await LoginCredentialsManager.get();
        if (savedCredentials) {
          setUsername(savedCredentials.username);
          setPassword(savedCredentials.password);
        }
      };
      loadCredentials();

      // 寤惰繜璁剧疆 Modal 灏辩华鐘舵€?
      const readyTimeout = setTimeout(() => {
        setIsModalReady(true);
      }, 300);

      return () => {
        clearTimeout(readyTimeout);
        setIsModalReady(false);
      };
    }
  }, [isLoginModalVisible, isSettingsPage]);

  // Focus management with better TV remote handling
  useEffect(() => {
    if (isModalReady && isLoginModalVisible && !isSettingsPage) {
      const isUsernameVisible = serverConfig?.StorageType !== "localstorage";

      // Use a small delay to ensure the modal is fully rendered
      const focusTimeout = setTimeout(() => {
        if (isUsernameVisible) {
          usernameInputRef.current?.focus();
        } else {
          passwordInputRef.current?.focus();
        }
      }, 300);

      return () => clearTimeout(focusTimeout);
    }
  }, [isModalReady, isLoginModalVisible, serverConfig, isSettingsPage]);

  // 娓呯悊 effect - 纭繚 Modal 鍏抽棴鏃舵竻鐞嗘墍鏈夌姸鎬?
  useEffect(() => {
    return () => {
      Keyboard.dismiss();
      setIsModalReady(false);
    };
  }, []);

  const handleLogin = async () => {
    const isLocalStorage = serverConfig?.StorageType === "localstorage";
    if (!password || (!isLocalStorage && !username)) {
      Toast.show({ type: "error", text1: "璇疯緭鍏ョ敤鎴峰悕鍜屽瘑鐮? });
      return;
    }
    setIsLoading(true);
    try {
      await api.login(isLocalStorage ? undefined : username, password);
      await checkLoginStatus(apiBaseUrl);
      await refreshPlayRecords();

      // Save credentials on successful login
      await LoginCredentialsManager.save({ username, password });

      Toast.show({ type: "success", text1: "鐧诲綍鎴愬姛" });
      // hideLoginModal();

      // // Show disclaimer alert after successful login
      // Alert.alert(
      //   "鍏嶈矗澹版槑",
      //   "鏈簲鐢ㄤ粎鎻愪緵褰辫淇℃伅鎼滅储鏈嶅姟锛屾墍鏈夊唴瀹瑰潎鏉ヨ嚜绗笁鏂圭綉绔欍€傛湰绔欎笉瀛樺偍浠讳綍瑙嗛璧勬簮锛屼笉瀵逛换浣曞唴瀹圭殑鍑嗙‘鎬с€佸悎娉曟€с€佸畬鏁存€ц礋璐ｃ€?,
      //   [{ text: "纭畾" }]
      // );

            // 鍦ㄧ櫥褰曟垚鍔熷悗娓呯悊鐘舵€侊紝鍐嶆樉绀?Alert
      const hideAndAlert = () => {
        hideLoginModal();
        setIsModalReady(false);
        Keyboard.dismiss();

        setTimeout(() => {
          Alert.alert(
            "鍏嶈矗澹版槑",
            "鏈簲鐢ㄤ粎鎻愪緵褰辫淇℃伅鎼滅储鏈嶅姟锛屾墍鏈夊唴瀹瑰潎鏉ヨ嚜绗笁鏂圭綉绔欍€傛湰绔欎笉瀛樺偍浠讳綍瑙嗛璧勬簮锛屼笉瀵逛换浣曞唴瀹圭殑鍑嗙‘鎬с€佸悎娉曟€с€佸畬鏁存€ц礋璐ｃ€?,
            [{ text: "纭畾" }]
          );
        }, 100);
      };

      // 浣跨敤 InteractionManager 纭繚 UI 绋冲畾鍚庡啀鎵ц
      InteractionManager.runAfterInteractions(hideAndAlert);

    } catch (error) {
      Toast.show({
        type: "error",
        text1: "鐧诲綍澶辫触",
        text2: error instanceof Error ? error.message : "鐢ㄦ埛鍚嶆垨瀵嗙爜閿欒",
      });
    } finally {
      setIsLoading(false);
    }
  };

  // Handle navigation between inputs using returnKeyType
  const handleUsernameSubmit = () => {
    passwordInputRef.current?.focus();
  };

  return (
    <Modal
      transparent={true}
      visible={isLoginModalVisible && !isSettingsPage}
      animationType="fade"
      onRequestClose={hideLoginModal}
    >
      <View style={styles.overlay}>
        <ThemedView style={styles.container}>
          <ThemedText style={styles.title}>闇€瑕佺櫥褰?/ThemedText>
          <ThemedText style={styles.subtitle}>鏈嶅姟鍣ㄩ渶瑕侀獙璇佹偍鐨勮韩浠?/ThemedText>
          {serverConfig?.StorageType !== "localstorage" && (
            <TextInput
              ref={usernameInputRef}
              style={styles.input}
              placeholder="璇疯緭鍏ョ敤鎴峰悕"
              placeholderTextColor="#888"
              value={username}
              onChangeText={setUsername}
              returnKeyType="next"
              onSubmitEditing={handleUsernameSubmit}
              blurOnSubmit={false}
            />
          )}
          <TextInput
            ref={passwordInputRef}
            style={styles.input}
            placeholder="璇疯緭鍏ュ瘑鐮?
            placeholderTextColor="#888"
            secureTextEntry
            value={password}
            onChangeText={setPassword}
            returnKeyType="go"
            onSubmitEditing={handleLogin}
          />
          <StyledButton
            text={isLoading ? "" : "鐧诲綍"}
            onPress={handleLogin}
            disabled={isLoading}
            style={styles.button}
            hasTVPreferredFocus={!serverConfig || serverConfig.StorageType === "localstorage"}
          >
            {isLoading && <ActivityIndicator color="#fff" />}
          </StyledButton>
        </ThemedView>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.6)",
    justifyContent: "center",
    alignItems: "center",
  },
  container: {
    width: "80%",
    maxWidth: 400,
    padding: 24,
    borderRadius: 12,
    alignItems: "center",
  },
  title: {
    fontSize: 22,
    fontWeight: "bold",
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 16,
    color: "#ccc",
    marginBottom: 20,
    textAlign: "center",
  },
  input: {
    width: "100%",
    height: 50,
    backgroundColor: "#333",
    borderRadius: 8,
    paddingHorizontal: 16,
    color: "#fff",
    fontSize: 16,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: "#555",
  },
  button: {
    width: "100%",
    height: 50,
  },
});

export default LoginModal;


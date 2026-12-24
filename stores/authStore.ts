import create from 'zustand';
import AsyncStorage from "@react-native-async-storage/async-storage";
import { api } from "@/services/api";
import { LoginCredentialsManager } from "@/services/storage";
import { useSettingsStore, getServerConfigPromise } from "./settingsStore";
import Toast from "react-native-toast-message";
import Logger from "@/utils/Logger";

const logger = Logger.withTag('AuthStore');

interface AuthState {
  isLoggedIn: boolean;
  isLoginModalVisible: boolean;
  showLoginModal: () => void;
  hideLoginModal: () => void;
  checkLoginStatus: (apiBaseUrl?: string) => Promise<void>;
  // 鐢ㄥ凡淇濆瓨鐨勭敤鎴峰悕/瀵嗙爜鑷姩閲嶈繛浼氳瘽锛涘け璐ユ墠寮圭櫥褰曟銆?
  restoreSession: () => Promise<void>;
  logout: () => Promise<void>;
}

// 骞跺彂鍘婚噸锛氬涓姹傚悓鏃?401 鏃跺彧瑙﹀彂涓€娆¤嚜鍔ㄧ櫥褰?
let restorePromise: Promise<void> | null = null;

const useAuthStore = create<AuthState>((set, get) => ({
  isLoggedIn: false,
  isLoginModalVisible: false,
  showLoginModal: () => set({ isLoginModalVisible: true }),
  hideLoginModal: () => set({ isLoginModalVisible: false }),
  checkLoginStatus: async (apiBaseUrl?: string) => {
    if (!apiBaseUrl) {
      set({ isLoggedIn: false, isLoginModalVisible: false });
      return;
    }
    try {
      // 纭繚鎷垮埌鏈嶅姟鍣ㄩ厤缃€傚喎鍚姩鏃剁涓€娆?getServerConfig 璇锋眰甯稿洜缃戠粶鏍堟湭灏辩华鑰屽け璐ワ紝
      // 鍥犳鏈€澶氶噸璇曞嚑娆★紙姣忔闂撮殧鐭殏绛夊緟锛夛紝鎷垮埌 StorageType 鎵嶇户缁紱鍏ㄩ儴澶辫触鎵嶆彁绀恒€?
      // 鐩存帴 await 鐪熷疄璇锋眰锛堜笉鐢ㄥ浐瀹氳秴鏃惰疆璇級锛屾棦澶勭悊"鎱?涔熷鐞?绗竴娆″け璐?銆?
      let serverConfig = useSettingsStore.getState().serverConfig;
      const maxAttempts = 3;
      for (let attempt = 0; attempt < maxAttempts && !serverConfig?.StorageType; attempt++) {
        if (attempt > 0) {
          // 閲嶈瘯鍓嶇煭鏆傜瓑寰咃紝缁欏喎鍚姩鐨勭綉缁?鏈嶅姟鍣ㄤ竴鐐规椂闂村氨缁?
          await new Promise((resolve) => setTimeout(resolve, 1000));
        }
        if (useSettingsStore.getState().isLoadingServerConfig) {
          // 宸插湪鍔犺浇锛氱洿鎺?await 姝ｅ湪杩涜鐨勮姹?Promise锛岀瓑瀹冪湡姝ｅ畬鎴?
          const pending = getServerConfigPromise();
          if (pending) {
            await pending;
          }
        } else {
          // 灏氭湭寮€濮嬫媺鍙栵紙鎴栦笂娆″け璐ワ級锛氫富鍔ㄦ媺鍙栧苟绛夊緟缁撴灉
          await useSettingsStore.getState().fetchServerConfig();
        }
        serverConfig = useSettingsStore.getState().serverConfig;
      }

      if (!serverConfig?.StorageType) {
        // 鍒拌繖閲岃鏄庨厤缃‘瀹炴媺鍙栧け璐ワ紙缃戠粶涓嶉€?鍦板潃閿欒/鎺ュ彛寮傚父锛?
        Toast.show({ type: "error", text1: "璇锋鏌ョ綉缁滄垨鑰呮湇鍔″櫒鍦板潃鏄惁鍙敤" });
        return;
      }

      const authToken = await AsyncStorage.getItem('authCookies');
      if (!authToken || authToken.trim() === '') {
        if (serverConfig && serverConfig.StorageType === "localstorage") {
          const loginResult = await api.login().catch(() => {
            set({ isLoggedIn: false, isLoginModalVisible: true });
          });
          if (loginResult && loginResult.ok) {
            set({ isLoggedIn: true });
          }
        } else {
          // 闈?localstorage锛氶渶瑕佽处鍙峰瘑鐮併€備紭鍏堢敤宸蹭繚瀛樺嚟鎹嚜鍔ㄩ噸鏂扮櫥褰曪紝
          // 浼氳瘽瓒呮椂(401)鏃朵篃鑳介潤榛樼画鏈燂紝鍙湁閲嶇櫥澶辫触鎵嶅脊鐧诲綍妗嗐€?
          await get().restoreSession();
        }
      } else {
        set({ isLoggedIn: true, isLoginModalVisible: false });
      }
    } catch (error) {
      logger.error("Failed to check login status:", error);
      if (error instanceof Error && error.message === "UNAUTHORIZED") {
        // 浼氳瘽宸茶繃鏈燂細鐢ㄤ繚瀛樼殑鍑嵁灏濊瘯鑷姩閲嶈繛锛屽け璐ュ啀寮圭櫥褰曟銆?
        await get().restoreSession();
      } else {
        set({ isLoggedIn: false });
      }
    }
  },
  restoreSession: async () => {
    // 骞跺彂鍘婚噸锛氬涓?401 鍚屾椂瑙﹀彂鏃跺彧鎵ц涓€娆¤嚜鍔ㄧ櫥褰?
    if (!restorePromise) {
      restorePromise = (async () => {
        const creds = await LoginCredentialsManager.get();
        if (!creds || !creds.username) {
          // 鏃犲彲鐢ㄥ嚟鎹紝闇€瑕佺敤鎴锋墜鍔ㄧ櫥褰曘€?
          set({ isLoggedIn: false, isLoginModalVisible: true });
          return;
        }
        try {
          // 鐢ㄤ繚瀛樼殑鐢ㄦ埛鍚?瀵嗙爜鑷姩鐧诲綍锛屾湇鍔″櫒浼氬湪鎴愬姛鏃跺埛鏂?authCookies銆?
          const result = await api.login(creds.username, creds.password);
          if (result && result.ok) {
            set({ isLoggedIn: true, isLoginModalVisible: false });
          } else {
            throw new Error("UNAUTHORIZED");
          }
        } catch (error) {
          // 鑷姩鐧诲綍澶辫触锛屼粛闇€鐢ㄦ埛鎵嬪姩杈撳叆銆?
          logger.warn("restoreSession auto-login failed, showing login modal.", error);
          await AsyncStorage.removeItem("authCookies");
          set({ isLoggedIn: false, isLoginModalVisible: true });
        }
      })().finally(() => {
        restorePromise = null;
      });
    }
    return restorePromise;
  },
  logout: async () => {
    try {
      await api.logout();
      set({ isLoggedIn: false, isLoginModalVisible: true });
    } catch (error) {
      logger.error("Failed to logout:", error);
    }
  },
}));

// 娉ㄥ唽浼氳瘽鎭㈠鍥炶皟锛欰PI 灞傞亣鍒?401 鏃惰嚜鍔ㄩ噸鐧诲苟閲嶈瘯
api.setSessionRestorer(async () => {
  await useAuthStore.getState().restoreSession();
  return useAuthStore.getState().isLoggedIn;
});

export default useAuthStore;


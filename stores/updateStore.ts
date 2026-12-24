import create from 'zustand';
import updateService from '../services/updateService';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Toast from 'react-native-toast-message';
import Logger from '@/utils/Logger';

const logger = Logger.withTag('UpdateStore');

interface UpdateState {
  // 鐘舵€?
  updateAvailable: boolean;
  currentVersion: string;
  remoteVersion: string;
  downloadUrl: string;
  downloading: boolean;
  downloadProgress: number;
  downloadedPath: string | null;
  error: string | null;
  lastCheckTime: number;
  skipVersion: string | null;
  showUpdateModal: boolean;
  isLatestVersion: boolean; // 鏂板锛氭槸鍚﹀凡鏄渶鏂扮増鏈?
  
  // 鎿嶄綔
  checkForUpdate: (silent?: boolean) => Promise<void>;
  startDownload: () => Promise<void>;
  installUpdate: () => Promise<void>;
  setShowUpdateModal: (show: boolean) => void;
  skipThisVersion: () => Promise<void>;
  reset: () => void;
}

const STORAGE_KEYS = {
  LAST_CHECK_TIME: 'update_last_check_time',
  SKIP_VERSION: 'update_skip_version',
};

export const useUpdateStore = create<UpdateState>((set, get) => ({
  // 鍒濆鐘舵€?
  updateAvailable: false,
  currentVersion: updateService.getCurrentVersion(),
  remoteVersion: '',
  downloadUrl: '',
  downloading: false,
  downloadProgress: 0,
  downloadedPath: null,
  error: null,
  lastCheckTime: 0,
  skipVersion: null,
  showUpdateModal: false,
  isLatestVersion: false, // 鏂板锛氬垵濮嬩负false

  // 妫€鏌ユ洿鏂?
  checkForUpdate: async (silent = false) => {
    try {
      set({ error: null, isLatestVersion: false });

      // 鑾峰彇璺宠繃鐨勭増鏈?
      const skipVersion = await AsyncStorage.getItem(STORAGE_KEYS.SKIP_VERSION);
      
      const versionInfo = await updateService.checkVersion();
      const isUpdateAvailable = updateService.isUpdateAvailable(versionInfo.version);
      
      // 濡傛灉鏈夋洿鏂颁笖涓嶆槸瑕佽烦杩囩殑鐗堟湰
      const shouldShowUpdate = isUpdateAvailable && versionInfo.version !== skipVersion;

      // 妫€鏌ユ槸鍚﹀凡缁忔槸鏈€鏂扮増鏈?
      const isLatest = !isUpdateAvailable;

      set({
        remoteVersion: versionInfo.version,
        downloadUrl: versionInfo.downloadUrl,
        updateAvailable: isUpdateAvailable,
        lastCheckTime: Date.now(),
        skipVersion,
        showUpdateModal: shouldShowUpdate && !silent,
        isLatestVersion: isLatest,
      });

      // 濡傛灉鏄墜鍔ㄦ鏌ヤ笖宸叉槸鏈€鏂扮増鏈紝鏄剧ず鎻愮ず
      if (!silent && isLatest) {
        Toast.show({
          type: 'success',
          text1: '宸叉槸鏈€鏂扮増鏈?,
          text2: `褰撳墠鐗堟湰 v${updateService.getCurrentVersion()} 宸叉槸鏈€鏂扮増鏈琡,
          visibilityTime: 3000,
        });
      }

      // 淇濆瓨鏈€鍚庢鏌ユ椂闂?
      await AsyncStorage.setItem(
        STORAGE_KEYS.LAST_CHECK_TIME,
        Date.now().toString()
      );
    } catch (error) {
      // console.info('妫€鏌ユ洿鏂板け璐?', error);
      set({ 
        error: error instanceof Error ? error.message : '妫€鏌ユ洿鏂板け璐?,
        updateAvailable: false,
        isLatestVersion: false,
      });
    }
  },

  // 寮€濮嬩笅杞?
  startDownload: async () => {
    const { downloadUrl } = get();
    
    if (!downloadUrl) {
      set({ error: '涓嬭浇鍦板潃鏃犳晥' });
      return;
    }

    try {
      set({ 
        downloading: true, 
        downloadProgress: 0, 
        error: null 
      });

      const filePath = await updateService.downloadApk(
        downloadUrl,
        (progress) => {
          set({ downloadProgress: progress });
        }
      );

      set({ 
        downloadedPath: filePath,
        downloading: false,
        downloadProgress: 100,
      });
    } catch (error) {
      // console.info('涓嬭浇澶辫触:', error);
      set({ 
        downloading: false,
        downloadProgress: 0,
        error: error instanceof Error ? error.message : '涓嬭浇澶辫触',
      });
    }
  },

  // 瀹夎鏇存柊
  installUpdate: async () => {
    const { downloadedPath } = get();
    
    if (!downloadedPath) {
      set({ error: '瀹夎鏂囦欢涓嶅瓨鍦? });
      return;
    }

    try {
      await updateService.installApk(downloadedPath);
      // 瀹夎寮€濮嬪悗锛屽叧闂脊绐?
      set({ showUpdateModal: false });
    } catch (error) {
      logger.error('瀹夎澶辫触:', error);
      set({ 
        error: error instanceof Error ? error.message : '瀹夎澶辫触',
      });
    }
  },

  // 璁剧疆鏄剧ず鏇存柊寮圭獥
  setShowUpdateModal: (show: boolean) => {
    set({ showUpdateModal: show });
  },

  // 璺宠繃姝ょ増鏈?
  skipThisVersion: async () => {
    const { remoteVersion } = get();
    
    if (remoteVersion) {
      await AsyncStorage.setItem(STORAGE_KEYS.SKIP_VERSION, remoteVersion);
      set({ 
        skipVersion: remoteVersion,
        showUpdateModal: false,
      });
    }
  },

  // 閲嶇疆鐘舵€?
  reset: () => {
    set({
      downloading: false,
      downloadProgress: 0,
      downloadedPath: null,
      error: null,
      showUpdateModal: false,
      isLatestVersion: false, // 閲嶇疆鏃朵篃瑕侀噸缃繖涓姸鎬?
    });
  },
}));

// 鍒濆鍖栨椂鍔犺浇瀛樺偍鐨勬暟鎹?
export const initUpdateStore = async () => {
  try {
    const lastCheckTime = await AsyncStorage.getItem(STORAGE_KEYS.LAST_CHECK_TIME);
    const skipVersion = await AsyncStorage.getItem(STORAGE_KEYS.SKIP_VERSION);
    
    useUpdateStore.setState({
      lastCheckTime: lastCheckTime ? parseInt(lastCheckTime, 10) : 0,
      skipVersion: skipVersion || null,
    });
  } catch (error) {
    logger.error('鍒濆鍖栨洿鏂板瓨鍌ㄥけ璐?', error);
  }
};

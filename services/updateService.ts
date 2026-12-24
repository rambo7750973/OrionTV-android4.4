// UpdateService.ts
import * as FileSystem from '@/services/fileSystemCompat';
import * as IntentLauncher from '@/services/intentLauncherCompat';
// import * as Device from 'expo-device';
import Toast from 'react-native-toast-message';
import { version as currentVersion } from '../package.json';
import { UPDATE_CONFIG } from '../constants/UpdateConfig';
import Logger from '@/utils/Logger';
import { Platform } from 'react-native';

const logger = Logger.withTag('UpdateService');

interface VersionInfo {
  version: string;
  downloadUrl: string;
}

/**
 * 鍙湪 Android 骞冲彴浣跨敤鐨勫父閲忥紙iOS 涓嶄細璧板埌涓嬭浇/瀹夎娴佺▼锛?
 */
const ANDROID_MIME_TYPE = 'application/vnd.android.package-archive';

class UpdateService {
  private static instance: UpdateService;
  static getInstance(): UpdateService {
    if (!UpdateService.instance) {
      UpdateService.instance = new UpdateService();
    }
    return UpdateService.instance;
  }

  /** --------------------------------------------------------------
   *  1锔忊儯 杩滅▼鐗堟湰妫€鏌ワ紙淇濇寔涓嶅彉锛屽彧鏄妸 fetch 鍖呰鎴?async/await锛?
   * --------------------------------------------------------------- */
  async checkVersion(): Promise<VersionInfo> {
    const maxRetries = 3;
    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 10_000);
        const response = await fetch(UPDATE_CONFIG.GITHUB_RAW_URL, {
          signal: controller.signal,
        });
        clearTimeout(timeoutId);
        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`);
        }
        const remotePackage = await response.json();
        const remoteVersion = remotePackage.version as string;
        return {
          version: remoteVersion,
          downloadUrl: UPDATE_CONFIG.getDownloadUrl(remoteVersion),
        };
      } catch (e) {
        logger.warn(`checkVersion attempt ${attempt}/${maxRetries}`, e);
        if (attempt === maxRetries) {
          Toast.show({
            type: 'error',
            text1: '妫€鏌ユ洿鏂板け璐?,
            text2: '鏃犳硶鑾峰彇鐗堟湰淇℃伅锛岃妫€鏌ョ綉缁?,
          });
          throw e;
        }
        // 鎸囨暟閫€閬?
        await new Promise(r => setTimeout(r, 2_000 * attempt));
      }
    }
    // 杩欏彞姘歌繙璧颁笉鍒帮紝浠呬负 TypeScript 鎶ラ敊
    throw new Error('Unexpected');
  }

  /** --------------------------------------------------------------
   *  2锔忊儯 娓呯悊鏃х殑 APK 鏂囦欢锛堜娇鐢?expo-file-system 鐨?API锛?
   * --------------------------------------------------------------- */
  private async cleanOldApkFiles(): Promise<void> {
    try {
      const dirUri = FileSystem.documentDirectory; // e.g. file:///data/user/0/.../files/
      if (!dirUri) {
        throw new Error('Document directory is not available');
      }
      const listing = await FileSystem.readDirectoryAsync(dirUri);
      const apkFiles = listing.filter(name => name.startsWith('OrionTV_v') && name.endsWith('.apk'));

      if (apkFiles.length <= 2) return;

      const sorted = apkFiles.sort((a, b) => {
        const numA = parseInt(a.replace(/[^0-9]/g, ''), 10);
        const numB = parseInt(b.replace(/[^0-9]/g, ''), 10);
        return numB - numA; // 鍊掑簭锛堟渶鏂板湪鍓嶏級
      });

      const stale = sorted.slice(2); // 淇濈暀鏈€鏂扮殑涓や釜
      for (const file of stale) {
        const path = `${dirUri}${file}`;
        try {
          await FileSystem.deleteAsync(path, { idempotent: true });
          logger.debug(`Deleted old APK: ${file}`);
        } catch (e) {
          logger.warn(`Failed to delete ${file}`, e);
        }
      }
    } catch (e) {
      logger.warn('cleanOldApkFiles error', e);
    }
  }

  /** --------------------------------------------------------------
   *  3锔忊儯 涓嬭浇 APK锛堜娇鐢?expo-file-system 鐨勪笅杞?API锛?
   * --------------------------------------------------------------- */
  async downloadApk(
    url: string,
    onProgress?: (percent: number) => void,
  ): Promise<string> {
    const maxRetries = 3;
    await this.cleanOldApkFiles();

    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        const timestamp = Date.now();
        const fileName = `OrionTV_v${timestamp}.apk`;
        const fileUri = `${FileSystem.documentDirectory}${fileName}`;

        // expo-file-system 鎶婁笅杞借繘搴﹀洖璋冨弬鏁扮粺涓€涓?`{totalBytesWritten, totalBytesExpectedToWrite}`
        const downloadResumable = FileSystem.createDownloadResumable(
          url,
          fileUri,
          {
            // Android 闇€瑕佸湪 AndroidManifest 涓０鏄?INTERNET銆乄RITE_EXTERNAL_STORAGE (API 33+ 浣跨敤 MANAGE_EXTERNAL_STORAGE)
            // 杩欓噷涓嶄娇鐢ㄧ郴缁熶笅杞界鐞嗗櫒锛屽洜涓烘垜浠兂鑷繁鎺у埗杩涘害鍥炶皟銆?
          },
          progress => {
            if (onProgress && progress.totalBytesExpectedToWrite) {
              const percent = Math.floor(
                (progress.totalBytesWritten / progress.totalBytesExpectedToWrite) * 100,
              );
              onProgress(percent);
            }
          },
        );

        const result = await downloadResumable.downloadAsync();
        if (result && result.uri) {
          logger.debug(`APK downloaded to ${result.uri}`);
          return result.uri;
        } else {
          throw new Error('Download failed: No URI available');
        }
      } catch (e) {
        logger.warn(`downloadApk attempt ${attempt}/${maxRetries}`, e);
        if (attempt === maxRetries) {
          Toast.show({
            type: 'error',
            text1: '涓嬭浇澶辫触',
            text2: 'APK 涓嬭浇鍑虹幇閿欒锛岃妫€鏌ョ綉缁?,
          });
          throw e;
        }
        // 鎸囨暟閫€閬?
        await new Promise(r => setTimeout(r, 3_000 * attempt));
      }
    }
    // 鍚屼笂锛岀悊璁轰笉浼氬埌杩欓噷
    throw new Error('Download failed');
  }

  /** --------------------------------------------------------------
   *  4锔忊儯 瀹夎 APK锛堝彧鍦?Android 鍙敤锛屼娇鐢?expo-intent-launcher锛?
   * --------------------------------------------------------------- */
  async installApk(fileUri: string): Promise<void> {
    // 鈶?鍏堢‘璁ゆ枃浠跺瓨鍦?
    const exists = await FileSystem.getInfoAsync(fileUri);
    if (!exists.exists) {
      throw new Error(`APK not found at ${fileUri}`);
    }

    // 鈶?鎶?file:// 杞垚 content://锛孍xpo鈥慒ileSystem 宸茬粡瀹炵幇浜?FileProvider
    const contentUri = await FileSystem.getContentUriAsync(fileUri);

    // 鈶?鍙湪 Android 閲屾墽琛?
    if (Platform.OS === 'android') {
      try {
        // FLAG_ACTIVITY_NEW_TASK = 0x10000000 (1)
        // FLAG_GRANT_READ_URI_PERMISSION = 0x00000010
        const flags = 1 | 0x00000010;   // 1 | 16

        await IntentLauncher.startActivityAsync('android.intent.action.VIEW', {
          data: contentUri,          // 蹇呴』鏄?content://
          type: ANDROID_MIME_TYPE,   // application/vnd.android.package-archive
          flags,
        });
      } catch (e: any) {
        // 缁熶竴閿欒鎻愮ず
        if (e.message?.includes('Activity not found')) {
          Toast.show({
            type: 'error',
            text1: '瀹夎澶辫触',
            text2: '绯荤粺娌℃湁鎵惧埌鍙互鎵撳紑 APK 鐨勫簲鐢紝璇锋鏌ョ郴缁熻缃?,
          });
        } else if (e.message?.includes('permission')) {
          Toast.show({
            type: 'error',
            text1: '瀹夎澶辫触',
            text2: '璇峰湪璁剧疆閲屽厑璁糕€滄湭鐭ユ潵婧愨€濆畨瑁?,
          });
        } else {
          Toast.show({
            type: 'error',
            text1: '瀹夎澶辫触',
            text2: '鏈煡閿欒锛岃绋嶅悗閲嶈瘯',
          });
        }
        throw e;
      }
    } else {
      // iOS 璁惧涓嶆敮鎸佺洿鎺ュ畨瑁?APK
      Toast.show({
        type: 'error',
        text1: '瀹夎澶辫触',
        text2: 'iOS 璁惧鏃犳硶鐩存帴瀹夎 APK',
      });
      throw new Error('APK install not supported on iOS');
    }
  }

  /** --------------------------------------------------------------
   *  5锔忊儯 鐗堟湰姣斿宸ュ叿锛堜繚鎸佸師鏉ョ殑瀹炵幇锛?
   * --------------------------------------------------------------- */
  compareVersions(v1: string, v2: string): number {
    const p1 = v1.split('.').map(Number);
    const p2 = v2.split('.').map(Number);
    for (let i = 0; i < Math.max(p1.length, p2.length); i++) {
      const n1 = p1[i] ?? 0;
      const n2 = p2[i] ?? 0;
      if (n1 > n2) return 1;
      if (n1 < n2) return -1;
    }
    return 0;
  }
  getCurrentVersion(): string {
    return currentVersion;
  }
  isUpdateAvailable(remoteVersion: string): boolean {
    return this.compareVersions(remoteVersion, currentVersion) > 0;
  }
}

/* 鍗曚緥瀵煎嚭 */
export default UpdateService.getInstance();


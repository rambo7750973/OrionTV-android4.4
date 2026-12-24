import create from 'zustand';
import { api, SearchResult, PlayRecord } from "@/services/api";
import { PlayRecordManager } from "@/services/storage";
import useAuthStore from "./authStore";
import { useSettingsStore } from "./settingsStore";

export type RowItem = (SearchResult | PlayRecord) & {
  id: string;
  source: string;
  title: string;
  poster: string;
  progress?: number;
  play_time?: number;
  lastPlayed?: number;
  episodeIndex?: number;
  sourceName?: string;
  totalEpisodes?: number;
  year?: string;
  rate?: string;
};

export interface Category {
  title: string;
  type?: "movie" | "tv" | "record";
  tag?: string;
  tags?: string[];
}

const initialCategories: Category[] = [
  { title: "鏈€杩戞挱鏀?, type: "record" },
  { title: "鐑棬鍓ч泦", type: "tv", tag: "鐑棬" },
  { title: "鐢佃鍓?, type: "tv", tags: ["鍥戒骇鍓?, "缇庡墽", "鑻卞墽", "闊╁墽", "鏃ュ墽", "娓墽", "鏃ユ湰鍔ㄧ敾", "鍔ㄧ敾"] },
  {
    title: "鐢靛奖",
    type: "movie",
    tags: [
      "鐑棬",
      "鏈€鏂?,
      "缁忓吀",
      "璞嗙摚楂樺垎",
      "鍐烽棬浣崇墖",
      "鍗庤",
      "娆х編",
      "闊╁浗",
      "鏃ユ湰",
      "鍔ㄤ綔",
      "鍠滃墽",
      "鐖辨儏",
      "绉戝够",
      "鎮枒",
      "鎭愭€?,
    ],
  },
  { title: "缁艰壓", type: "tv", tag: "缁艰壓" },
  { title: "璞嗙摚 Top250", type: "movie", tag: "top250" },
];

// 娣诲姞缂撳瓨椤规帴鍙?
interface CacheItem {
  data: RowItem[];
  timestamp: number;
  type: 'movie' | 'tv' | 'record';
  hasMore: boolean;
}

const CACHE_EXPIRE_TIME = 5 * 60 * 1000; // 5鍒嗛挓杩囨湡
const MAX_CACHE_SIZE = 10; // 鏈€澶х紦瀛樺閲?
const MAX_ITEMS_PER_CACHE = 40; // 姣忎釜缂撳瓨鏈€澶ф潯鐩暟

const getCacheKey = (category: Category) => {
  return `${category.type || 'unknown'}-${category.title}-${category.tag || ''}`;
};

const isValidCache = (cacheItem: CacheItem) => {
  return Date.now() - cacheItem.timestamp < CACHE_EXPIRE_TIME;
};

interface HomeState {
  categories: Category[];
  selectedCategory: Category;
  contentData: RowItem[];
  loading: boolean;
  loadingMore: boolean;
  pageStart: number;
  hasMore: boolean;
  error: string | null;
  fetchInitialData: () => Promise<void>;
  loadMoreData: () => Promise<void>;
  selectCategory: (category: Category) => void;
  refreshPlayRecords: () => Promise<void>;
  clearError: () => void;
}

// 鍐呭瓨缂撳瓨锛屽簲鐢ㄧ敓鍛藉懆鏈熷唴鏈夋晥
const dataCache = new Map<string, CacheItem>();

const useHomeStore = create<HomeState>((set, get) => ({
  categories: initialCategories,
  selectedCategory: initialCategories[0],
  contentData: [],
  loading: true,
  loadingMore: false,
  pageStart: 0,
  hasMore: true,
  error: null,

  fetchInitialData: async () => {
    const { apiBaseUrl } = useSettingsStore.getState();
    await useAuthStore.getState().checkLoginStatus(apiBaseUrl);

    const { selectedCategory } = get();
    const cacheKey = getCacheKey(selectedCategory);

    // 鏈€杩戞挱鏀句笉缂撳瓨锛屽缁堝疄鏃惰幏鍙?
    if (selectedCategory.type === 'record') {
      set({ loading: true, contentData: [], pageStart: 0, hasMore: true, error: null });
      await get().loadMoreData();
      return;
    }

    // 妫€鏌ョ紦瀛?
    if (dataCache.has(cacheKey) && isValidCache(dataCache.get(cacheKey)!)) {
      const cachedData = dataCache.get(cacheKey)!;
      set({
        loading: false,
        contentData: cachedData.data,
        pageStart: cachedData.data.length,
        hasMore: cachedData.hasMore,
        error: null
      });
      return;
    }

    set({ loading: true, contentData: [], pageStart: 0, hasMore: true, error: null });
    await get().loadMoreData();
  },

  loadMoreData: async () => {
    const { selectedCategory, pageStart, loadingMore, hasMore } = get();
    if (loadingMore || !hasMore) return;

    if (pageStart > 0) {
      set({ loadingMore: true });
    }

    try {
      if (selectedCategory.type === "record") {
        const { isLoggedIn } = useAuthStore.getState();
        if (!isLoggedIn) {
          set({ contentData: [], hasMore: false });
          return;
        }
        const records = await PlayRecordManager.getAll();
        const rowItems = Object.entries(records)
          .map(([key, record]) => {
            const [source, id] = key.split("+");
            return {
              ...record,
              id,
              source,
              progress: record.play_time / record.total_time,
              poster: record.cover,
              sourceName: record.source_name,
              episodeIndex: record.index,
              totalEpisodes: record.total_episodes,
              lastPlayed: record.save_time,
              play_time: record.play_time,
            };
          })
          // .filter((record) => record.progress !== undefined && record.progress > 0 && record.progress < 1)
          .sort((a, b) => (b.lastPlayed || 0) - (a.lastPlayed || 0));

        set({ contentData: rowItems, hasMore: false });
      } else if (selectedCategory.type && selectedCategory.tag) {
        const result = await api.getDoubanData(
          selectedCategory.type,
          selectedCategory.tag,
          20,
          pageStart
        );

        const newItems = result.list.map((item) => ({
          ...item,
          id: item.title,
          source: "douban",
        })) as RowItem[];

        const cacheKey = getCacheKey(selectedCategory);

        if (pageStart === 0) {
          // 娓呯悊杩囨湡缂撳瓨
          for (const [key, value] of dataCache.entries()) {
            if (!isValidCache(value)) {
              dataCache.delete(key);
            }
          }

          // 濡傛灉缂撳瓨澶ぇ锛屽垹闄ゆ渶鏃х殑椤?
          if (dataCache.size >= MAX_CACHE_SIZE) {
            const oldestKey = Array.from(dataCache.keys())[0];
            dataCache.delete(oldestKey);
          }

          // 闄愬埗缂撳瓨鐨勬暟鎹潯鐩暟锛屼絾涓嶉檺鍒舵樉绀虹殑鏁版嵁
          const cacheItems = newItems.slice(0, MAX_ITEMS_PER_CACHE);

          // 瀛樺偍鏂扮紦瀛?
          dataCache.set(cacheKey, {
            data: cacheItems,
            timestamp: Date.now(),
            type: selectedCategory.type,
            hasMore: true // 濮嬬粓涓?true锛屽洜涓烘垜浠厑璁哥户缁姞杞?
          });

          set({
            contentData: newItems, // 浣跨敤瀹屾暣鐨勬柊鏁版嵁
            pageStart: newItems.length,
            hasMore: result.list.length !== 0,
          });
        } else {
          // 澧為噺鍔犺浇鏃舵洿鏂扮紦瀛?
          const existingCache = dataCache.get(cacheKey);
          if (existingCache) {
            // 鍙湁褰撶紦瀛樻暟鎹皯浜庢渶澶ч檺鍒舵椂鎵嶆洿鏂扮紦瀛?
            if (existingCache.data.length < MAX_ITEMS_PER_CACHE) {
              const updatedData = [...existingCache.data, ...newItems];
              const limitedCacheData = updatedData.slice(0, MAX_ITEMS_PER_CACHE);

              dataCache.set(cacheKey, {
                ...existingCache,
                data: limitedCacheData,
                hasMore: true // 濮嬬粓涓?true锛屽洜涓烘垜浠厑璁哥户缁姞杞?
              });
            }
          }

          // 鏇存柊鐘舵€佹椂浣跨敤鎵€鏈夋暟鎹?
          set((state) => ({
            contentData: [...state.contentData, ...newItems],
            pageStart: state.pageStart + newItems.length,
            hasMore: result.list.length !== 0,
          }));
        }
      } else if (selectedCategory.tags) {
        // It's a container category, do not load content, but clear current content
        set({ contentData: [], hasMore: false });
      } else {
        set({ hasMore: false });
      }
    } catch (err: any) {
      let errorMessage = "鍔犺浇澶辫触锛岃閲嶈瘯";

      if (err.message === "API_URL_NOT_SET") {
        errorMessage = "璇风偣鍑诲彸涓婅璁剧疆鎸夐挳锛岄厤缃偍鐨勬湇鍔″櫒鍦板潃";
      } else if (err.message === "UNAUTHORIZED") {
        // 浼氳瘽瓒呮椂锛欰PI 灞傚凡灏濊瘯鑷姩閲嶇櫥骞堕噸璇曪紝浠嶅け璐ヨ鏄庨噸鐧讳篃娌℃垚鍔燂紝
        // 姝ゆ椂鎵嶆彁绀虹敤鎴烽噸鏂扮櫥褰曪紙鐧诲綍妗嗙敱 restoreSession 寮瑰嚭锛夈€?
        errorMessage = "璁よ瘉澶辫触锛岃閲嶆柊鐧诲綍";
      } else if (err.message.includes("Network")) {
        errorMessage = "缃戠粶杩炴帴澶辫触锛岃妫€鏌ョ綉缁滆繛鎺?;
      } else if (err.message.includes("timeout")) {
        errorMessage = "璇锋眰瓒呮椂锛岃妫€鏌ョ綉缁滄垨鏈嶅姟鍣ㄧ姸鎬?;
      } else if (err.message.includes("404")) {
        errorMessage = "鏈嶅姟鍣ˋPI璺緞涓嶆纭紝璇锋鏌ユ湇鍔″櫒閰嶇疆";
      } else if (err.message.includes("500")) {
        errorMessage = "鏈嶅姟鍣ㄥ唴閮ㄩ敊璇紝璇疯仈绯荤鐞嗗憳";
      } else if (err.message.includes("403")) {
        errorMessage = "璁块棶琚嫆缁濓紝璇锋鏌ユ潈闄愯缃?;
      }

      set({ error: errorMessage });
    } finally {
      set({ loading: false, loadingMore: false });
    }
  },

  selectCategory: (category: Category) => {
    const currentCategory = get().selectedCategory;
    const cacheKey = getCacheKey(category);

    if (currentCategory.title !== category.title || currentCategory.tag !== category.tag) {
      set({
        selectedCategory: category,
        contentData: [],
        pageStart: 0,
        hasMore: true,
        error: null
      });

      if (category.type === 'record') {
        get().fetchInitialData();
        return;
      }

      const cachedData = dataCache.get(cacheKey);
      if (cachedData && isValidCache(cachedData)) {
        set({
          contentData: cachedData.data,
          pageStart: cachedData.data.length,
          hasMore: cachedData.hasMore,
          loading: false
        });
      } else {
        // 鍒犻櫎杩囨湡缂撳瓨
        if (cachedData) {
          dataCache.delete(cacheKey);
        }
        get().fetchInitialData();
      }
    }
  },

  refreshPlayRecords: async () => {
    const { apiBaseUrl } = useSettingsStore.getState();
    // 璁剧疆灏氭湭鍔犺浇瀹屾垚锛坅piBaseUrl 涓虹┖锛夋椂鏃犳硶鍒ゆ柇鐧诲綍鎬侊紝鐩存帴璺宠繃锛?
    // 閬垮厤鍐峰惎鍔ㄩ甯э紙瀛愮粍浠?focus 鏃╀簬 loadSettings 瀹屾垚锛夎鍒?鏈€杩戞挱鏀?鍒嗙被銆?
    if (!apiBaseUrl) return;
    await useAuthStore.getState().checkLoginStatus(apiBaseUrl);
    const { isLoggedIn } = useAuthStore.getState();
    if (!isLoggedIn) {
      set((state) => {
        const recordCategoryExists = state.categories.some((c) => c.type === "record");
        if (recordCategoryExists) {
          const newCategories = state.categories.filter((c) => c.type !== "record");
          if (state.selectedCategory.type === "record") {
            get().selectCategory(newCategories[0] || null);
          }
          return { categories: newCategories };
        }
        return {};
      });
      return;
    }
    const records = await PlayRecordManager.getAll();
    const hasRecords = Object.keys(records).length > 0;
    set((state) => {
      const recordCategoryExists = state.categories.some((c) => c.type === "record");
      if (hasRecords && !recordCategoryExists) {
        return { categories: [initialCategories[0], ...state.categories] };
      }
      if (!hasRecords && recordCategoryExists) {
        const newCategories = state.categories.filter((c) => c.type !== "record");
        if (state.selectedCategory.type === "record") {
          get().selectCategory(newCategories[0] || null);
        }
        return { categories: newCategories };
      }
      return {};
    });

    get().fetchInitialData();
  },

  clearError: () => {
    set({ error: null });
  },
}));

export default useHomeStore;


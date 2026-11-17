import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * Local read-through cache so the app still renders when the server is out of
 * reach (off the tailnet, Cosmos rebooting). The server is always the source of
 * truth — this is only ever used to paint something while a fetch is in flight
 * or has failed.
 *
 * Keys are namespaced per user: family members share a browser profile in
 * principle, and one account must never render another's cached schedule.
 */
const key = (userId: number, name: string) => `@boodays_cache_${userId}_${name}`;

export const readCache = async <T>(userId: number, name: string): Promise<T | null> => {
  try {
    const raw = await AsyncStorage.getItem(key(userId, name));
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
};

export const writeCache = async (userId: number, name: string, value: unknown): Promise<void> => {
  try {
    await AsyncStorage.setItem(key(userId, name), JSON.stringify(value));
  } catch {
    // A full or evicted store is not worth surfacing; the server still has it.
  }
};

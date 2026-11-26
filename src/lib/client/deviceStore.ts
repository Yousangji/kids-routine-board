import { clear, createStore, del, get, set, type UseStore } from "idb-keyval";

/**
 * IndexedDB key-value store for this device. The store is created on first use because
 * `indexedDB` does not exist while Next renders on the server.
 */
let store: UseStore | undefined;

function getStore(): UseStore {
  store ??= createStore("kids-routine-board", "device");
  return store;
}

export const deviceKv = {
  get: <T>(key: string): Promise<T | undefined> => get<T>(key, getStore()),
  set: (key: string, value: unknown): Promise<void> => set(key, value, getStore()),
  del: (key: string): Promise<void> => del(key, getStore()),
  clear: (): Promise<void> => clear(getStore()),
};

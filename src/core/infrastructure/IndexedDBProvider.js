import { StorageProvider } from './StorageProvider.js';

function toCloneable(value) {
  if (value === undefined || value === null || typeof value !== 'object') {
    return typeof value === 'bigint' ? value.toString() : value;
  }
  return JSON.parse(
    JSON.stringify(value, (_k, v) => (typeof v === 'bigint' ? v.toString() : v)),
  );
}

/**
 * Robust IndexedDB implementation for large-scale data (Margaret Hamilton style)
 */
export class IndexedDBProvider extends StorageProvider {
  constructor(dbName = 'TargetsFiDB', storeName = 'keyValueStore') {
    super();
    this.dbName = dbName;
    this.storeName = storeName;
    this.db = null;
  }

  async _getDB() {
    if (this.db) return this.db;

    return new Promise((resolve, reject) => {
      try {
        const request = indexedDB.open(this.dbName, 1);

        request.onupgradeneeded = (event) => {
          const db = event.target.result;
          if (!db.objectStoreNames.contains(this.storeName)) {
            db.createObjectStore(this.storeName);
          }
        };

        request.onsuccess = (event) => {
          this.db = event.target.result;
          resolve(this.db);
        };

        request.onerror = (event) => {
          console.warn('IndexedDB failed, falling back to LocalStorage:', event.target.error);
          this.useFallback = true;
          resolve(null);
        };
      } catch (e) {
        this.useFallback = true;
        resolve(null);
      }
    });
  }

  _safeLocalGet(key) {
    try {
      return JSON.parse(localStorage.getItem(`fallback_${key}`) || 'null');
    } catch {
      return null;
    }
  }

  _safeLocalSet(key, serialized) {
    try {
      localStorage.setItem(`fallback_${key}`, serialized);
    } catch {
      // Ignore quota / private-mode storage errors
    }
  }

  async get(key) {
    if (this.useFallback) return this._safeLocalGet(key);
    const db = await this._getDB();
    if (!db) return this._safeLocalGet(key);
    
    return new Promise((resolve) => {
      const transaction = db.transaction(this.storeName, 'readonly');
      const store = transaction.objectStore(this.storeName);
      const request = store.get(key);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(this._safeLocalGet(key));
    });
  }

  async set(key, value) {
    const cleanValue = toCloneable(value);
    const serialized = JSON.stringify(cleanValue);
    if (this.useFallback) {
      this._safeLocalSet(key, serialized);
      return;
    }
    const db = await this._getDB();
    if (!db) {
      this._safeLocalSet(key, serialized);
      return;
    }

    return new Promise((resolve) => {
      try {
        const transaction = db.transaction(this.storeName, 'readwrite');
        const store = transaction.objectStore(this.storeName);
        const request = store.put(cleanValue, key);
        request.onsuccess = () => resolve();
        request.onerror = () => {
          this._safeLocalSet(key, serialized);
          resolve();
        };
      } catch {
        this._safeLocalSet(key, serialized);
        resolve();
      }
    });
  }

  async remove(key) {
    const db = await this._getDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(this.storeName, 'readwrite');
      const store = transaction.objectStore(this.storeName);
      const request = store.delete(key);
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  }

  async getAllKeys() {
    const db = await this._getDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(this.storeName, 'readonly');
      const store = transaction.objectStore(this.storeName);
      const request = store.getAllKeys();
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }
}

import { IndexedDBProvider } from './IndexedDBProvider.js';

/**
 * Factory for creating storage instances (Dependency Inversion)
 */
export class StorageFactory {
  static _instance = null;

  static getInstance() {
    if (!this._instance) {
      // Default to IndexedDB for robustness
      this._instance = new IndexedDBProvider();
    }
    return this._instance;
  }

  /**
   * Orchestrates migration from LocalStorage to IndexedDB (One-time process)
   */
  static async migrateFromLocalStorage() {
    const storage = this.getInstance();
    const migratedKey = 'tf_migration_complete';
    
    if (localStorage.getItem(migratedKey)) return;

    console.log('Starting data migration to IndexedDB...');
    
    const keysToMigrate = [
      'trading_journal',
      'my_targets',
      'cryptoTargets',
      'cryptoExtraTargets',
      'user_config',
      'watchlist',
      'econCalendarCache',
      'econCalendarCacheTime'
    ];

    for (const key of keysToMigrate) {
      const data = localStorage.getItem(key);
      if (data) {
        try {
          await storage.set(key, JSON.parse(data));
          console.log(`Migrated: ${key}`);
        } catch (e) {
          console.error(`Failed to migrate ${key}:`, e);
        }
      }
    }

    localStorage.setItem(migratedKey, 'true');
    console.log('Migration complete.');
  }
}

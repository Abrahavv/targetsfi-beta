/**
 * Abstract class defining the storage contract (Interface Segregation & Dependency Inversion)
 */
export class StorageProvider {
  async get(key) { throw new Error('Method not implemented'); }
  async set(key, value) { throw new Error('Method not implemented'); }
  async remove(key) { throw new Error('Method not implemented'); }
  async clear() { throw new Error('Method not implemented'); }
  async getAllKeys() { throw new Error('Method not implemented'); }
}

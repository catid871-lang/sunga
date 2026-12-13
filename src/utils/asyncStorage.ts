/**
 * Adaptateur AsyncStorage universel pour SUNGA.
 * Fonctionne de façon transparente avec localStorage en environnement Web / Vite,
 * et respecte l'interface standard d'AsyncStorage pour React Native / Expo.
 */
class SungaAsyncStorage {
  private memoryFallback: Map<string, string> = new Map();

  async getItem(key: string): Promise<string | null> {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        return window.localStorage.getItem(key);
      }
      return this.memoryFallback.get(key) ?? null;
    } catch (e) {
      console.warn(`[AsyncStorage] Erreur lecture pour la clé "${key}":`, e);
      return this.memoryFallback.get(key) ?? null;
    }
  }

  async setItem(key: string, value: string): Promise<void> {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(key, value);
      }
      this.memoryFallback.set(key, value);
    } catch (e) {
      console.warn(`[AsyncStorage] Erreur écriture pour la clé "${key}":`, e);
      this.memoryFallback.set(key, value);
    }
  }

  async removeItem(key: string): Promise<void> {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.removeItem(key);
      }
      this.memoryFallback.delete(key);
    } catch (e) {
      console.warn(`[AsyncStorage] Erreur suppression pour la clé "${key}":`, e);
      this.memoryFallback.delete(key);
    }
  }

  async clear(): Promise<void> {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.clear();
      }
      this.memoryFallback.clear();
    } catch (e) {
      console.warn('[AsyncStorage] Erreur vidage du stockage:', e);
      this.memoryFallback.clear();
    }
  }

  async getAllKeys(): Promise<readonly string[]> {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        return Object.keys(window.localStorage);
      }
      return Array.from(this.memoryFallback.keys());
    } catch (e) {
      return Array.from(this.memoryFallback.keys());
    }
  }
}

export const AsyncStorage = new SungaAsyncStorage();
export default AsyncStorage;

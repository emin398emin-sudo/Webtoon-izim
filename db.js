const DB_NAME = "WebtoonStudioDB";
const DB_VERSION = 1;
const SETTINGS_KEY = "wt_settings_v1";

const DEFAULT_SETTINGS = {
  groqKey: "",
  openrouterKey: "",
  geminiKey: "",
  textProvider: "groq",
  imageProvider: "mock",
  customUrl: "",
  customToken: "",
  cfUrl: "",
  pollinationsKey: ""
};

window.WTDB = {
  getSettings() {
    try {
      const raw = localStorage.getItem(SETTINGS_KEY);
      return raw ? { ...DEFAULT_SETTINGS, ...JSON.parse(raw) } : { ...DEFAULT_SETTINGS };
    } catch {
      return { ...DEFAULT_SETTINGS };
    }
  },

  saveSettings(partial) {
    const next = { ...this.getSettings(), ...partial };
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
    return next;
  },

  clearKeysOnly() {
    this.saveSettings({
      groqKey: "",
      openrouterKey: "",
      geminiKey: "",
      customUrl: "",
      customToken: "",
  customToken: "",
      cfUrl: "",
      pollinationsKey: ""
    });
  },

  openDB() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = (e) => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains("series")) {
          db.createObjectStore("series", { keyPath: "id" });
        }
        if (!db.objectStoreNames.contains("episodes")) {
          const epStore = db.createObjectStore("episodes", { keyPath: "id" });
          epStore.createIndex("seriesId", "seriesId", { unique: false });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  },

  async tx(storeName, mode, fn) {
    const db = await this.openDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(storeName, mode);
      const store = transaction.objectStore(storeName);
      const result = fn(store);
      transaction.oncomplete = () => resolve(result?.result ?? result);
      transaction.onerror = () => reject(transaction.error);
    });
  },

  async getAllSeries() {
    const db = await this.openDB();
    return new Promise((resolve, reject) => {
      const req = db.transaction("series", "readonly").objectStore("series").getAll();
      req.onsuccess = () => resolve((req.result || []).sort((a, b) => b.updatedAt - a.updatedAt));
      req.onerror = () => reject(req.error);
    });
  },

  async saveSeries(series) {
    series.updatedAt = Date.now();
    await this.tx("series", "readwrite", (s) => s.put(series));
    return series;
  },

  async deleteSeries(seriesId) {
    const episodes = await this.getEpisodesBySeries(seriesId);
    for (const ep of episodes) {
      await this.deleteEpisode(ep.id);
    }
    await this.tx("series", "readwrite", (s) => s.delete(seriesId));
  },

  async getAllEpisodes() {
    const db = await this.openDB();
    return new Promise((resolve, reject) => {
      const req = db.transaction("episodes", "readonly").objectStore("episodes").getAll();
      req.onsuccess = () => resolve((req.result || []).sort((a, b) => b.updatedAt - a.updatedAt));
      req.onerror = () => reject(req.error);
    });
  },

  async getEpisodesBySeries(seriesId) {
    const all = await this.getAllEpisodes();
    return all.filter((ep) => ep.seriesId === seriesId);
  },

  async getEpisode(id) {
    const db = await this.openDB();
    return new Promise((resolve, reject) => {
      const req = db.transaction("episodes", "readonly").objectStore("episodes").get(id);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
  },

  async saveEpisode(episode) {
    episode.updatedAt = Date.now();
    await this.tx("episodes", "readwrite", (s) => s.put(episode));
    return episode;
  },

  async deleteEpisode(id) {
    await this.tx("episodes", "readwrite", (s) => s.delete(id));
  },

  async findIncompleteEpisode() {
    const all = await this.getAllEpisodes();
    return all.find((ep) => ep.status === "drawing") || null;
  },

  async wipeEverything() {
    localStorage.clear();
    await new Promise((resolve, reject) => {
      const req = indexedDB.deleteDatabase(DB_NAME);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
      req.onblocked = () => resolve();
    });
  },

  blobToDataURL(blob) {
    return new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(r.result);
      r.onerror = () => reject(r.error);
      r.readAsDataURL(blob);
    });
  },

  async dataURLToBlob(dataUrl) {
    const res = await fetch(dataUrl);
    return res.blob();
  },

  async exportAllJSON() {
    const series = await this.getAllSeries();
    const episodes = await this.getAllEpisodes();
    const serializedEpisodes = [];
    for (const ep of episodes) {
      const panels = [];
      for (const p of ep.panels || []) {
        const copy = { ...p };
        if (copy.imageBlob instanceof Blob) {
          copy.imageDataUrl = await this.blobToDataURL(copy.imageBlob);
          delete copy.imageBlob;
        }
        panels.push(copy);
      }
      serializedEpisodes.push({ ...ep, panels });
    }
    return JSON.stringify({ version: 1, exportedAt: Date.now(), series, episodes: serializedEpisodes });
  },

  async importAllJSON(jsonText) {
    const data = JSON.parse(jsonText);
    if (!Array.isArray(data.series) || !Array.isArray(data.episodes)) {
      throw new Error("Geçersiz yedek dosyası.");
    }
    for (const s of data.series) {
      await this.saveSeries(s);
    }
    for (const ep of data.episodes) {
      const panels = [];
      for (const p of ep.panels || []) {
        const copy = { ...p };
        if (copy.imageDataUrl) {
          copy.imageBlob = await this.dataURLToBlob(copy.imageDataUrl);
          delete copy.imageDataUrl;
        }
        panels.push(copy);
      }
      await this.saveEpisode({ ...ep, panels });
    }
  }
};

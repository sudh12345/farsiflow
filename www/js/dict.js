/**
 * Public re-export shim for offline dictionary service.
 * Kept strictly free of audio/TTS dependencies.
 */
export {
  normalizeFa,
  formatBytes,
  loadDictManifest,
  getDictMeta,
  searchDictionary
} from './services/dictionary.js';

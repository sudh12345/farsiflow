/**
 * Public re-export shim for unified audio engine.
 */
export {
  AUDIO_CACHE_NAME,
  isAudioPlaying,
  purgeLegacyAudioCache,
  pruneStaleAudioCache,
  loadAudioManifest,
  getAudioStats,
  hasBundledAudio,
  getDownloadedPacks,
  isPackDownloaded,
  getPackFileCount,
  getPackCachedCount,
  downloadAudioPack,
  removeAudioPack,
  stopAudio,
  speak
} from './services/audio.js';

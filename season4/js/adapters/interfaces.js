/**
 * Phase 1 <-> Phase 2 (Firebase/Firestore/FCM) adapter contract definitions.
 * Feature modules depend only on store/session APIs backed by these contracts.
 */

/**
 * @typedef {Object} StateStorageAdapter
 * @property {() => object} loadState
 * @property {(state: object) => { ok: boolean, fallbackMemory?: boolean, warning?: string }} saveState
 * @property {() => object|null} loadFamilyKey
 * @property {(record: object) => boolean} saveFamilyKey
 * @property {() => void} clearFamilyKey
 */

/**
 * @typedef {Object} VaultStorageAdapter
 * @property {() => object|null} loadEncryptedOverrides
 * @property {(envelope: object) => boolean} saveEncryptedOverrides
 * @property {() => void} clearOverrides
 */

/**
 * @typedef {Object} NoticeAdapter
 * @property {() => Promise<{ version: string, updatedAt: string, notices: Array<object>, addedPlaces: Array<object>, fromCache?: boolean }>} fetchFeed
 */

/**
 * @typedef {Object} PublishAdapter
 * @property {(pat: string, payload: object, message: string) => Promise<{ ok: boolean, sha?: string, url?: string, error?: string }>} publishFeed
 */

export const ADAPTER_CONTRACTS = Object.freeze([
  'StateStorageAdapter',
  'VaultStorageAdapter',
  'NoticeAdapter',
  'PublishAdapter'
]);

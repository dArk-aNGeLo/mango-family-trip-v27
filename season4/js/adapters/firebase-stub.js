/**
 * Phase 2 Firebase/Firestore/FCM extension stubs.
 * Implementing these classes allows real-time push notices and shared checklists
 * without modifying any Layer 4 feature modules.
 */

export function createFirebasePhase2Stub() {
  return {
    enabled: false,
    async fetchFeed() {
      throw new Error('Phase 2 Firebase adapter is not configured.');
    },
    async subscribeNotices() {
      return () => {};
    },
    async requestPushPermission() {
      return { ok: false, reason: 'Phase 2 not enabled' };
    }
  };
}

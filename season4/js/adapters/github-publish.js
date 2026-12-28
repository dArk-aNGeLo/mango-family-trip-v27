/**
 * Optional 1-click GitHub Contents API publisher for season4/data.json (notices & shared addedPlaces).
 * - Fine-grained PAT (github_pat_*) kept strictly in RAM (zero persistent storage!).
 * - Hardcoded single repository path (season4/data.json).
 * - Strict schema whitelist & pre-flight PII/secret blocking guard before commit.
 * - Zero token leakage in errors, logs, or toasts.
 */

import { GITHUB_REPO_OWNER, GITHUB_REPO_NAME, GITHUB_DATA_PATH } from '../data/public-shell.js';
import { bytesToBase64 } from '../core/crypto.js';
import { sanitizeNoticeFeed } from './static-notice.js';

const CONTENTS_API_URL = `https://api.github.com/repos/${GITHUB_REPO_OWNER}/${GITHUB_REPO_NAME}/contents/${GITHUB_DATA_PATH}`;
const MAX_FEED_BYTES = 32 * 1024;
const PREFLIGHT_SECRET_RE = /(?:\b(?:01[016789][-\s.]?\d{3,4}[-\s.]?\d{4}|ghp_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|AIza[0-9A-Za-z\-_]{20,}|sk-[A-Za-z0-9]{20,}|xox[baprs]-[A-Za-z0-9-]{10,}|AKIA[0-9A-Z]{16}|EXP-\d{8}-\d{8})\b|(?:^|[^A-Za-z0-9])(?:\+|00)\d{1,3}[\s.-]?\d{2,4}[\s.-]?\d{3,4}[\s.-]?\d{3,4}(?![A-Za-z0-9])|[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,})/;
const PUBLISH_TIMEOUT_MS = 10_000;

export function validatePatFormat(pat) {
  const token = String(pat ?? '').trim();
  if (!token) return { ok: false, error: 'GitHub Fine-grained PAT 토큰을 입력해 주세요.' };
  if (!token.startsWith('github_pat_')) {
    return { ok: false, error: '보안을 위해 Fine-grained PAT(github_pat_로 시작)만 허용됩니다.' };
  }
  if (token.length < 30 || token.length > 300) {
    return { ok: false, error: '토큰 형식이 올바르지 않습니다.' };
  }
  return { ok: true, token };
}

export function validatePublishPayload(payload, opts = {}) {
  const cleaned = sanitizeNoticeFeed(payload);
  const serialized = JSON.stringify({
    version: cleaned.version || 'v27',
    updatedAt: new Date().toISOString().slice(0, 10),
    notices: cleaned.notices,
    addedPlaces: cleaned.addedPlaces,
    ...(cleaned.plan ? { plan: cleaned.plan } : {})
  }, null, 2);

  const bytes = new TextEncoder().encode(serialized).length;
  if (bytes > MAX_FEED_BYTES) {
    return { ok: false, error: 'data.json 크기가 32KB 상한을 초과했습니다.' };
  }
  if (PREFLIGHT_SECRET_RE.test(serialized)) {
    return { ok: false, error: '보안 차단: 공지/장소 내용에 개인 전화번호, 이메일, 예약번호 또는 토큰 패턴이 감지되었습니다.' };
  }
  const extraTerms = Array.isArray(opts?.extraBlockedTerms) ? opts.extraBlockedTerms : [];
  if (extraTerms.length > 0) {
    const lowerSerialized = serialized.toLowerCase();
    for (const rawTerm of extraTerms) {
      const term = String(rawTerm ?? '').trim();
      if (term.length >= 5 && lowerSerialized.includes(term.toLowerCase())) {
        return { ok: false, error: '보안 차단: 공지/장소 내용에 가족 예약번호 또는 민감정보가 감지되었습니다.' };
      }
    }
  }
  return { ok: true, serialized, data: JSON.parse(serialized) };
}

async function fetchWithTimeout(url, options, timeoutMs = PUBLISH_TIMEOUT_MS) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

function mapHttpError(status) {
  if (status === 401) return '인증 실패(401): 토큰이 만료되었거나 올바르지 않습니다.';
  if (status === 403) return '권한 거부(403): 저장소 Contents Read and write 권한을 확인하세요.';
  if (status === 404) return '경로 없음(404): 저장소 또는 season4/data.json 경로를 확인하세요.';
  if (status === 409) return '충돌(409): 원격 파일이 방금 수정되었습니다. 다시 시도해 주세요.';
  return `발행 실패(HTTP ${status}): 잠시 후 다시 시도해 주세요.`;
}

export function createGitHubPublishAdapter() {
  let inFlight = false;
  return {
    async publishFeed(pat, payload, commitMessage = 'chore: update season4 notices, plan & shared places', opts = {}) {
      if (inFlight) {
        return { ok: false, error: '이미 발행을 진행 중입니다. 잠시만 기다려 주세요.' };
      }

      const tokenCheck = validatePatFormat(pat);
      if (!tokenCheck.ok) return { ok: false, error: tokenCheck.error };

      const payloadCheck = validatePublishPayload(payload, opts);
      if (!payloadCheck.ok) return { ok: false, error: payloadCheck.error };

      const headers = {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${tokenCheck.token}`,
        'X-GitHub-Api-Version': '2022-11-28'
      };

      const fetchOpts = {
        credentials: 'omit',
        cache: 'no-store',
        referrerPolicy: 'no-referrer'
      };

      inFlight = true;
      try {
        // 1) Fetch current file SHA (required for update)
        const getRes = await fetchWithTimeout(`${CONTENTS_API_URL}?ref=main`, {
          method: 'GET',
          headers,
          ...fetchOpts
        });
        if (!getRes.ok) {
          return { ok: false, error: mapHttpError(getRes.status) };
        }
        const currentMeta = await getRes.json();
        const sha = typeof currentMeta?.sha === 'string' ? currentMeta.sha : undefined;

        // 2) PUT updated data.json
        const contentB64 = bytesToBase64(new TextEncoder().encode(payloadCheck.serialized + '\n'));
        const safeMsg = String(commitMessage || 'chore: update season4 data.json').slice(0, 100);

        const putRes = await fetchWithTimeout(CONTENTS_API_URL, {
          method: 'PUT',
          headers: { ...headers, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: safeMsg,
            content: contentB64,
            branch: 'main',
            ...(sha ? { sha } : {})
          }),
          ...fetchOpts
        });

        if (!putRes.ok) {
          return { ok: false, error: mapHttpError(putRes.status) };
        }
        const putJson = await putRes.json();
        return {
          ok: true,
          sha: putJson?.content?.sha || '',
          url: putJson?.commit?.html_url || ''
        };
      } catch (err) {
        if (err?.name === 'AbortError') {
          return { ok: false, error: 'GitHub 응답 시간이 초과(10초)되었습니다. 잠시 후 다시 시도하거나 JSON 복사를 이용해 주세요.' };
        }
        return { ok: false, error: '네트워크 오류로 GitHub 발행에 실패했습니다. JSON 복사로 수동 반영해 주세요.' };
      } finally {
        inFlight = false;
      }
    }
  };
}

const TOKEN_KEY = "krikbuzz_token";
const USER_KEY = "krikbuzz_user";
const SNAPSHOT_PREFIX = "krikbuzz_snapshot_";

export function getStoredToken() {
  try {
    return localStorage.getItem(TOKEN_KEY) || "";
  } catch {
    return "";
  }
}

export function getStoredUser() {
  try {
    const raw = localStorage.getItem(USER_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function setStoredAuth(token, user) {
  try {
    if (token && user) {
      localStorage.setItem(TOKEN_KEY, token);
      localStorage.setItem(USER_KEY, JSON.stringify(user));
    } else {
      localStorage.removeItem(TOKEN_KEY);
      localStorage.removeItem(USER_KEY);
    }
  } catch {
    // ignore quota/private mode errors
  }
}

export function saveCachedSnapshot(matchId, snapshot) {
  try {
    localStorage.setItem(
      `${SNAPSHOT_PREFIX}${matchId}`,
      JSON.stringify({ savedAt: Date.now(), snapshot })
    );
  } catch {
    // ignore
  }
}

export function loadCachedSnapshot(matchId) {
  try {
    const raw = localStorage.getItem(`${SNAPSHOT_PREFIX}${matchId}`);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export async function apiRequest(path, { method = "GET", body, token } = {}) {
  const headers = { "Content-Type": "application/json" };
  const activeToken = token ?? getStoredToken();
  if (activeToken) {
    headers.Authorization = `Bearer ${activeToken}`;
  }

  const res = await fetch(path, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || `Request failed (${res.status})`);
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return {
    data,
    instanceId: res.headers.get("X-Krikbuzz-Instance") || "",
  };
}

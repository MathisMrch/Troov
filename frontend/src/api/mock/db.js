
import { seed } from './data';

const STORAGE_KEY = 'sm_mock_db_v2';

function load() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) return JSON.parse(saved);
  } catch {
  }
  return structuredClone(seed);
}

export const db = load();

export function save() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
  } catch {
  }
}

export function resetMockDb() {
  localStorage.removeItem(STORAGE_KEY);
  window.location.reload();
}

export function publicUser({ password: _password, ...user }) {
  return user;
}

export function userIdFromToken(token) {
  return token?.startsWith('mock-') ? token.slice(5) : null;
}

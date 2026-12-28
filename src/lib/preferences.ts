// Preferences are optional in private tabs and when storage is full.
export function readPreference(storage: 'sessionStorage' | 'localStorage', key: string) {
  try { return window[storage].getItem(key) } catch { return null }
}

export function savePreference(storage: 'sessionStorage' | 'localStorage', key: string, value: string) {
  try { window[storage].setItem(key, value) } catch { /* State still lives in React. */ }
}

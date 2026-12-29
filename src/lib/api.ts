const BASE_URL = import.meta.env.VITE_API_URL || "https://api.envopoolsg.com";

export function getAuthHeaders(): Record<string, string> {
  const token = localStorage.getItem("token");
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }
  return headers;
}

// How many saves (anything but a GET) are waiting on the server — drives the progress bar
// at the top of the screen (components/SavingBar.tsx), so every tap shows something is happening.
let saving = 0;
const savingListeners = new Set<(n: number) => void>();
export function onSavingChange(fn: (n: number) => void) {
  savingListeners.add(fn);
  fn(saving);
  return () => { savingListeners.delete(fn); };
}
const setSaving = (n: number) => { saving = n; savingListeners.forEach((fn) => fn(n)); };

export async function apiFetch(path: string, options: RequestInit = {}) {
  const token = localStorage.getItem("token");
  // Don't set Content-Type for FormData — browser sets it with the correct multipart boundary
  const isFormData = options.body instanceof FormData;
  const headers: Record<string, string> = {
    ...(isFormData ? {} : { "Content-Type": "application/json" }),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers as Record<string, string> || {}),
  };
  const isSave = (options.method || "GET").toUpperCase() !== "GET";
  if (isSave) setSaving(saving + 1);
  try {
    return await fetch(`${BASE_URL}${path}`, { ...options, headers });
  } finally {
    if (isSave) setSaving(Math.max(0, saving - 1));
  }
}

export { BASE_URL };

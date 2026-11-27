// In-memory JWT token store (never stored in localStorage/sessionStorage)
let authToken: string | null = null;

export function setAuthToken(token: string | null) {
  authToken = token;
}

export function getAuthToken(): string | null {
  return authToken;
}

export class ApiError extends Error {
  status: number;
  code: string;

  constructor(message: string, status: number, code = "API_ERROR") {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const headers = new Headers(options.headers || {});
  if (authToken) {
    headers.set("Authorization", `Bearer ${authToken}`);
  }
  if (!(options.body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const response = await fetch(path, {
    ...options,
    headers,
  });

  const contentType = response.headers.get("content-type") || "";
  const isJson = contentType.includes("application/json");
  const payload = isJson ? await response.json() : await response.text();

  if (!response.ok) {
    const message =
      (isJson && payload && typeof payload.error === "string" && payload.error) ||
      `Request failed with status ${response.status}`;
    const code = (isJson && payload && typeof payload.code === "string" && payload.code) || "HTTP_ERROR";
    throw new ApiError(message, response.status, code);
  }

  return payload as T;
}

export function connectInterviewSocket(
  interviewId: string,
  onEvent: (event: string, payload: Record<string, unknown>) => void
): WebSocket | null {
  if (!authToken) return null;
  const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
  const wsUrl = `${protocol}//${window.location.host}/ws/interview?token=${encodeURIComponent(
    authToken
  )}&interviewId=${encodeURIComponent(interviewId)}`;

  const ws = new WebSocket(wsUrl);
  ws.onmessage = (evt) => {
    try {
      const parsed = JSON.parse(evt.data) as {
        event?: string;
        payload?: Record<string, unknown>;
      };
      if (parsed.event) {
        onEvent(parsed.event, parsed.payload || {});
      }
    } catch {
      // ignore malformed frames
    }
  };
  return ws;
}

import { isAxiosError } from "axios";

export interface AuthErrorInfo {
  status?: number;
  isServerError: boolean;
  message: string;
  data: any;
}

/**
 * Extracts a user-facing error message from auth API failures.
 * 4xx responses (< 500) preserve the backend validation message without spamming console.error.
 */
export function getAuthErrorInfo(
  err: unknown,
  fallbackMessage = "Something went wrong. Please try again.",
): AuthErrorInfo {
  if (isAxiosError(err)) {
    const status = err.response?.status;
    const data: any = err.response?.data;

    if (typeof status === "number") {
      if (status < 500) {
        const apiMessage =
          typeof data === "string"
            ? data.trim()
            : data?.message || data?.error;
        return {
          status,
          isServerError: false,
          message: apiMessage || fallbackMessage,
          data,
        };
      }

      return {
        status,
        isServerError: true,
        message: "Server error. Please try again later.",
        data,
      };
    }

    if (err.code === "ECONNABORTED") {
      return {
        isServerError: false,
        message: "Request timed out. Please try again.",
        data: null,
      };
    }

    return {
      isServerError: false,
      message: "Network error. Please check your internet connection.",
      data: null,
    };
  }

  const anyErr = err as any;
  const status = typeof anyErr?.status === "number" ? anyErr.status : undefined;
  const isServerError = typeof status === "number" && status >= 500;

  return {
    status,
    isServerError,
    message: isServerError
      ? "Server error. Please try again later."
      : anyErr?.message || fallbackMessage,
    data: null,
  };
}

export function getFetchAuthErrorMessage(
  status: number,
  data: any,
  fallbackMessage = "Something went wrong. Please try again.",
): string {
  if (status >= 500) {
    return "Server error. Please try again later.";
  }
  return data?.message || data?.error || fallbackMessage;
}

/**
 * For AuthContext methods: returns a structured `{ status: "error", message }`
 * object for < 500 responses so callers show the API popup cleanly, and throws
 * a normalized error for 5xx/network failures.
 */
export function handleAuthAxiosError(
  err: unknown,
  fallbackMessage = "Something went wrong. Please try again.",
) {
  const info = getAuthErrorInfo(err, fallbackMessage);

  if (typeof info.status === "number" && info.status < 500) {
    const payload =
      info.data && typeof info.data === "object" ? info.data : {};
    return {
      ...payload,
      status: "error",
      statusCode: info.status,
      message: info.message,
    };
  }

  console.error("Auth API error:", err);
  const normalizedError = new Error(info.message) as Error & {
    status?: number;
  };
  normalizedError.status = info.status;
  throw normalizedError;
}

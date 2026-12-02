// This lets us distinguish server errors from network errors.
export class ApiError extends Error {
  status: number;
  code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

interface ApiOptions extends RequestInit {}

export async function apiRequest<T>(
  endpoint: string,
  options: ApiOptions = {},
): Promise<T> {
  // Next.js forwards this request to the backend using rewrites.
  const response = await fetch(`/api/v1${endpoint}`, {
    ...options,
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...options.headers,
    },
  });

  const responseText = await response.text();

  let result: any = {};

  try {
    result = responseText ? JSON.parse(responseText) : {};
  } catch {
    throw new Error("Server returned an invalid response.");
  }

  if (!response.ok) {
    const subscriptionErrors = [
      "SUBSCRIPTION_EXPIRED",
      "SUBSCRIPTION_BLOCKED",
      "SUBSCRIPTION_REQUIRED",
    ];

    // Redirect the shop owner to the subscription page.
    if (
      subscriptionErrors.includes(result.code) &&
      typeof window !== "undefined" &&
      window.location.pathname !== "/subscription"
    ) {
      window.location.replace("/subscription");
    }

    throw new ApiError(
      result.message || "Something went wrong.",
      response.status,
      result.code,
    );
  }

  return result as T;
}

import * as SecureStore from "expo-secure-store";

export const API_URL = "https://shop-manager-backend-khaki.vercel.app/api/v1";
// export const API_URL = "http://192.168.2.132:5000/api/v1";

const TOKEN_KEY = "accessToken";
const USER_KEY = "authenticatedUser";

export type CloudSubscription = {
  subscription_id: string;
  shop_id: string;
  status: string;
  trial_starts_at: string | null;
  trial_ends_at: string | null;
  current_period_start: string | null;
  current_period_end: string | null;
  access_expires_at: string | null;
  has_eligible_pending_payment: boolean;
  plan_name: string;
  monthly_price: number | string;
  duration_days: number;
  trial_days: number;
  device_limit: number;
  payments: {
    id: string;
    amount: number;
    payment_method: string;
    transaction_reference: string | null;
    payment_date: string | null;
    period_start: string | null;
    period_end: string | null;
    status: string;
  }[];
};

export type AuthUser = {
  id: string;
  shop_id: string;
  full_name: string;
  email: string;
  role: "owner" | "helper";
};

type LoginResponse = {
  success: boolean;
  message: string;
  data: {
    accessToken: string;
    user: AuthUser;
  };
};

type MeResponse = {
  success: boolean;
  data: {
    user: AuthUser;
  };
};

export type CloudShop = {
  id: string;
  shop_name: string;
  phone: string | null;
  email: string | null;
  address: string | null;
  model_code_prefix: string;
  printing_enabled: boolean;
  created_at: string;
  updated_at: string;
};

export type CloudCategory = {
  id: string;
  shop_id: string;
  name: string;
  description: string | null;
  created_at: string;
  updated_at: string;
};

export type CloudProduct = {
  id: string;
  shop_id?: string;
  category_id: string | null;
  product_name: string;
  description: string | null;
  brand: string | null;
  material: string | null;
  color: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  category_name?: string | null;
  available_quantity?: number;
  average_landed_unit_cost?: string;
};

type CloudProductsResponse = {
  success: boolean;
  message: string;
  data: CloudProduct[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
};

type ProductResponse = {
  success: boolean;
  message: string;
  data: CloudProduct;
};

type ShopResponse = {
  success: boolean;
  message: string;
  data: CloudShop;
};

type CategoryResponse = {
  success: boolean;
  message: string;
  data: CloudCategory;
};

export class AuthRequestError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "AuthRequestError";
    this.status = status;
  }
}

export async function getMySubscription(): Promise<CloudSubscription> {
  const token = await getToken();

  if (!token) {
    throw new Error("Authentication token not found.");
  }

  const response = await fetch(`${API_URL}/subscriptions/me`, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      "x-client-type": "mobile",
    },
  });

  const result = await response.json();

  if (!response.ok || !result.success || !result.data?.subscription) {
    throw new Error(
      result.message || "Could not retrieve subscription information.",
    );
  }

  return result.data.subscription as CloudSubscription;
}
// Save JWT securely
export async function saveToken(token: string) {
  await SecureStore.setItemAsync(TOKEN_KEY, token);
}

// Get saved JWT
export async function getToken() {
  return await SecureStore.getItemAsync(TOKEN_KEY);
}

// Save authenticated user securely
export async function saveUser(user: AuthUser) {
  await SecureStore.setItemAsync(USER_KEY, JSON.stringify(user));
}

// Get cached authenticated user
export async function getSavedUser(): Promise<AuthUser | null> {
  const savedUser = await SecureStore.getItemAsync(USER_KEY);

  if (!savedUser) {
    return null;
  }

  try {
    return JSON.parse(savedUser) as AuthUser;
  } catch {
    await SecureStore.deleteItemAsync(USER_KEY);
    return null;
  }
}

// Remove saved token and user
export async function clearSession() {
  await SecureStore.deleteItemAsync(TOKEN_KEY);
  await SecureStore.deleteItemAsync(USER_KEY);
}

// Keep this function available for existing imports
export async function removeToken() {
  await clearSession();
}

// Login with email and password
export async function login(
  email: string,
  password: string,
): Promise<LoginResponse> {
  const response = await fetch(`${API_URL}/auth/login`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-client-type": "mobile",
    },
    body: JSON.stringify({
      email: email.trim().toLowerCase(),
      password,
    }),
  });

  const result: LoginResponse = await response.json();

  if (!response.ok || !result.success) {
    throw new Error(result.message || "Login failed.");
  }

  if (!result.data?.accessToken || !result.data?.user) {
    throw new Error("Invalid login response from server.");
  }

  // Save both token and user
  await saveToken(result.data.accessToken);
  await saveUser(result.data.user);

  return result;
}

// Validate saved JWT with backend
export async function getCurrentUser(): Promise<AuthUser> {
  const token = await getToken();

  if (!token) {
    throw new Error("Authentication token not found.");
  }

  const response = await fetch(`${API_URL}/auth/me`, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      "x-client-type": "mobile",
    },
  });

  const result: MeResponse = await response.json();

  if (!response.ok || !result.success || !result.data?.user) {
    throw new AuthRequestError(
      "Could not validate authentication session.",
      response.status,
    );
  }

  await saveUser(result.data.user);

  return result.data.user;
}

// Get authenticated shop
export async function getMyShop(): Promise<CloudShop> {
  const token = await getToken();

  if (!token) {
    throw new Error("Authentication token not found.");
  }

  const response = await fetch(`${API_URL}/shop/me`, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      "x-client-type": "mobile",
    },
  });

  const result: ShopResponse = await response.json();

  if (!response.ok || !result.success) {
    throw new Error(result.message || "Could not retrieve shop information.");
  }

  return result.data;
}

export async function updateMyShop(data: {
  shop_name: string;
  phone: string | null;
  email: string | null;
  address: string | null;
}): Promise<CloudShop> {
  const token = await getToken();

  if (!token) {
    throw new Error("Authentication token not found.");
  }

  const response = await fetch(`${API_URL}/shop/me`, {
    method: "PUT",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      "x-client-type": "mobile",
    },
    body: JSON.stringify(data),
  });

  const result: ShopResponse = await response.json();

  if (!response.ok || !result.success) {
    throw new Error(result.message || "Could not update shop information.");
  }

  return result.data;
}

export async function createCloudCategory(data: {
  id: string;
  name: string;
  description: string | null;
}): Promise<CloudCategory> {
  const token = await getToken();

  if (!token) {
    throw new Error("Authentication token not found.");
  }

  const response = await fetch(`${API_URL}/categories`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      "x-client-type": "mobile",
    },
    body: JSON.stringify(data),
  });

  const result: CategoryResponse = await response.json();

  if (!response.ok || !result.success) {
    throw new Error(result.message || "Could not create category.");
  }

  return result.data;
}

export async function createCloudProduct(data: {
  id: string;
  category_id: string | null;
  product_name: string;
  description: string | null;
  brand: string | null;
  material: string | null;
  color: string | null;
  is_active: boolean;
}): Promise<CloudProduct> {
  const token = await getToken();

  if (!token) {
    throw new Error("Authentication token not found.");
  }

  const response = await fetch(`${API_URL}/products`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      "x-client-type": "mobile",
    },
    body: JSON.stringify(data),
  });

  const result: ProductResponse = await response.json();

  if (!response.ok || !result.success) {
    throw new Error(result.message || "Could not synchronize product.");
  }

  return result.data;
}

// Fetch products from PostgreSQL
export async function getCloudProducts(
  page: number = 1,
  limit: number = 100,
): Promise<CloudProductsResponse> {
  const token = await getToken();

  if (!token) {
    throw new Error("Authentication token not found.");
  }

  const response = await fetch(
    `${API_URL}/products?page=${page}&limit=${limit}&status=all`,
    {
      method: "GET",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
        "x-client-type": "mobile",
      },
    },
  );

  const result: CloudProductsResponse = await response.json();

  if (!response.ok || !result.success) {
    throw new Error(result.message || "Could not fetch products.");
  }

  return result;
}

export type CloudExpense = {
  id: string;
  shop_id: string;
  category_id: string | null;
  title: string;
  description: string | null;
  amount: number;
  expense_type: "business" | "personal";
  expense_date: string;
  payment_method: string;
  reference_number: string | null;
  created_at: string;
  updated_at: string;
};

export async function createCloudExpense(data: {
  id: string;
  category_id: string | null;
  title: string;
  description: string | null;
  amount: number;
  expense_type: "business" | "personal";
  expense_date: string;
  payment_method: string;
  reference_number: string | null;
}): Promise<CloudExpense> {
  const token = await getToken();

  if (!token) {
    throw new Error("Authentication token not found.");
  }

  const response = await fetch(`${API_URL}/expenses`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      "x-client-type": "mobile",
    },
    body: JSON.stringify(data),
  });

  const result = await response.json();

  if (!response.ok || !result.success) {
    throw new Error(result.message || "Could not synchronize expense.");
  }

  return result.data;
}

export async function deleteCloudExpense(expenseId: string): Promise<void> {
  const token = await getToken();

  if (!token) {
    throw new Error("Authentication token not found.");
  }

  const response = await fetch(`${API_URL}/expenses/${expenseId}`, {
    method: "DELETE",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      "x-client-type": "mobile",
    },
  });

  const result = await response.json();

  if (!response.ok || !result.success) {
    throw new Error(result.message || "Could not delete cloud expense.");
  }
}

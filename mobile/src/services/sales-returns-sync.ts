import { API_URL, getToken } from "@/services/auth";
import { db, getShop } from "@/database/database";

type CloudReturn = {
  id: string;
  return_total: number | string;
  status: string;
  updated_at: string;
};

export async function syncSaleReturns(): Promise<void> {
  const shop = getShop();

  if (!shop) return;

  const token = await getToken();

  if (!token) return;

  const response = await fetch(`${API_URL}/sales/returns/dashboard-sync`, {
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      "x-client-type": "mobile",
    },
  });

  const result = await response.json();

  if (!response.ok || !result.success) {
    throw new Error(result.message || "Failed to sync returns.");
  }

  const returns: CloudReturn[] = result.data;

  db.withTransactionSync(() => {
    for (const item of returns) {
      db.runSync(
        `INSERT INTO sale_returns (
          id,
          shop_id,
          return_total_paisa,
          status,
          updated_at
        )
        VALUES (?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          return_total_paisa = excluded.return_total_paisa,
          status = excluded.status,
          updated_at = excluded.updated_at`,
        [
          item.id,
          shop.id,
          Math.round(Number(item.return_total) * 100),
          item.status,
          item.updated_at,
        ],
      );
    }
  });
}

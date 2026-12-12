import { db, getShop } from "@/database/database";
import { updateMyShop } from "@/services/auth";

export async function syncShop() {
  const shop = getShop();

  if (!shop) {
    throw new Error("Local shop not found.");
  }

  if (shop.sync_status !== "pending") {
    return {
      success: true,
      message: "Shop is already synced.",
    };
  }

  try {
    // Send local shop information to backend
    await updateMyShop({
      shop_name: shop.shop_name,
      phone: shop.phone,
      email: shop.email,
      address: shop.address,
    });

    // Mark as synced and remove queue entry
    db.withTransactionSync(() => {
      // Check that local values have not changed during the request
      const currentShop = getShop();

      if (
        currentShop &&
        currentShop.id === shop.id &&
        currentShop.shop_name === shop.shop_name &&
        currentShop.phone === shop.phone &&
        currentShop.email === shop.email &&
        currentShop.address === shop.address
      ) {
        db.runSync(
          `UPDATE shops
           SET sync_status = 'synced'
           WHERE id = ?;`,
          [shop.id],
        );

        db.runSync(
          `DELETE FROM sync_queue
           WHERE entity_type = 'shops'
           AND entity_id = ?;`,
          [String(shop.id)],
        );
      }
    });

    return {
      success: true,
      message: "Shop synchronized successfully.",
    };
  } catch (error) {
    // Keep the shop pending for another attempt
    db.runSync(
      `UPDATE sync_queue
       SET attempts = attempts + 1,
           last_error = ?
       WHERE entity_type = 'shops'
       AND entity_id = ?;`,
      [
        error instanceof Error ? error.message : "Shop sync failed.",
        String(shop.id),
      ],
    );

    throw error;
  }
}

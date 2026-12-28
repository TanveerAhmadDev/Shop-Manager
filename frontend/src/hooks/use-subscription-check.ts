import { useEffect } from "react";

import { apiRequest } from "@/lib/api";

/**
 * Send a shop without an active subscription to the Subscription page when a
 * form opens. Otherwise it would only happen on saving, and the form is lost.
 */
export function useSubscriptionCheck() {
  useEffect(() => {
    // apiRequest does the redirect. Any other error, such as being offline,
    // is shown when the form is saved.
    apiRequest("/purchases?limit=1").catch(() => {});
  }, []);
}

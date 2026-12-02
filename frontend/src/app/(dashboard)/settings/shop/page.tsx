"use client";

import { useEffect, useState } from "react";
import { Building2, Loader2, Save, RotateCcw } from "lucide-react";

import { apiRequest } from "@/lib/api";
import { toast } from "@/components/ui/toast";
import SettingsSidebar from "@/components/settings/settings-sidebar";

interface Shop {
  id: string;
  shop_name: string;
  phone: string | null;
  email: string | null;
  address: string | null;
  model_code_prefix: string;
  printing_enabled: boolean;
  created_at: string;
  updated_at: string;
}

interface ShopResponse {
  success: boolean;
  message: string;
  data: Shop;
}

interface ShopFormData {
  shop_name: string;
  phone: string;
  email: string;
  address: string;
}

const emptyForm: ShopFormData = {
  shop_name: "",
  phone: "",
  email: "",
  address: "",
};

export default function ShopSettingsPage() {
  const [shop, setShop] = useState<Shop | null>(null);

  const [formData, setFormData] = useState<ShopFormData>(emptyForm);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // ----------------------------------------
  // GET SHOP INFORMATION
  // ----------------------------------------

  const fetchShop = async () => {
    try {
      setLoading(true);

      const response = await apiRequest<ShopResponse>("/shop/me");

      setShop(response.data);

      setFormData({
        shop_name: response.data.shop_name || "",
        phone: response.data.phone || "",
        email: response.data.email || "",
        address: response.data.address || "",
      });
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "Failed to load shop information.";

      toast.add({ title: message, type: "error" });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchShop();
  }, []);

  // ----------------------------------------
  // HANDLE INPUT CHANGES
  // ----------------------------------------

  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>,
  ) => {
    const { name, value } = e.target;

    setFormData((previous) => ({
      ...previous,
      [name]: value,
    }));
  };

  // ----------------------------------------
  // RESET FORM
  // ----------------------------------------

  const handleCancel = () => {
    if (!shop) return;

    setFormData({
      shop_name: shop.shop_name || "",
      phone: shop.phone || "",
      email: shop.email || "",
      address: shop.address || "",
    });
  };

  // ----------------------------------------
  // UPDATE SHOP INFORMATION
  // ----------------------------------------

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    if (!formData.shop_name.trim()) {
      toast.add({ title: "Shop name is required." });
      return;
    }

    try {
      setSaving(true);

      const response = await apiRequest<ShopResponse>("/shop/me", {
        method: "PUT",
        body: JSON.stringify({
          shop_name: formData.shop_name.trim(),
          phone: formData.phone.trim(),
          email: formData.email.trim(),
          address: formData.address.trim(),
        }),
      });

      setShop(response.data);

      setFormData({
        shop_name: response.data.shop_name || "",
        phone: response.data.phone || "",
        email: response.data.email || "",
        address: response.data.address || "",
      });

      toast.add({ title: response.message });
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "Failed to update shop information.";

      toast.add({ title: message });
    } finally {
      setSaving(false);
    }
  };

  // ----------------------------------------
  // LOADING STATE
  // ----------------------------------------

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6 p-4 sm:p-6 lg:flex-row lg:p-8">
      {/* SETTINGS SIDEBAR */}
      <SettingsSidebar />

      {/* MAIN CONTENT */}
      <div className="min-w-0 flex-1 space-y-6">
        {/* PAGE HEADING */}
        <div>
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <Building2 className="h-6 w-6" />
            </div>

            <div>
              <h1 className="text-2xl font-bold tracking-tight">
                Shop Information
              </h1>

              <p className="text-sm text-muted-foreground">
                Manage your furniture shop details.
              </p>
            </div>
          </div>
        </div>

        {/* SHOP INFORMATION FORM */}
        <form onSubmit={handleSubmit}>
          <div className="overflow-hidden rounded-2xl border border-border bg-card">
            <div className="border-b border-border p-5">
              <h2 className="font-semibold">Basic Information</h2>

              <p className="mt-1 text-sm text-muted-foreground">
                Update the contact and business information of your shop.
              </p>
            </div>

            <div className="space-y-5 p-5">
              {/* SHOP NAME */}
              <div className="space-y-2">
                <label htmlFor="shop_name" className="text-sm font-medium">
                  Shop Name <span className="text-destructive">*</span>
                </label>

                <input
                  id="shop_name"
                  name="shop_name"
                  type="text"
                  value={formData.shop_name}
                  onChange={handleChange}
                  placeholder="Enter shop name"
                  maxLength={150}
                  required
                  disabled={saving}
                  className="h-11 w-full rounded-lg border border-input bg-background px-3 text-sm outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20 disabled:opacity-60"
                />
              </div>

              {/* PHONE */}
              <div className="space-y-2">
                <label htmlFor="phone" className="text-sm font-medium">
                  Phone Number
                </label>

                <input
                  id="phone"
                  name="phone"
                  type="tel"
                  value={formData.phone}
                  onChange={handleChange}
                  placeholder="e.g. 03XXXXXXXXX"
                  maxLength={20}
                  disabled={saving}
                  className="h-11 w-full rounded-lg border border-input bg-background px-3 text-sm outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20 disabled:opacity-60"
                />
              </div>

              {/* EMAIL */}
              <div className="space-y-2">
                <label htmlFor="email" className="text-sm font-medium">
                  Email Address
                </label>

                <input
                  id="email"
                  name="email"
                  type="email"
                  value={formData.email}
                  onChange={handleChange}
                  placeholder="Enter shop email"
                  maxLength={150}
                  disabled={saving}
                  className="h-11 w-full rounded-lg border border-input bg-background px-3 text-sm outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20 disabled:opacity-60"
                />
              </div>

              {/* ADDRESS */}
              <div className="space-y-2">
                <label htmlFor="address" className="text-sm font-medium">
                  Shop Address
                </label>

                <textarea
                  id="address"
                  name="address"
                  value={formData.address}
                  onChange={handleChange}
                  placeholder="Enter complete shop address"
                  rows={3}
                  disabled={saving}
                  className="w-full resize-y rounded-lg border border-input bg-background px-3 py-3 text-sm outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20 disabled:opacity-60"
                />
              </div>
            </div>

            {/* FORM ACTIONS */}
            <div className="flex flex-col-reverse justify-end gap-3 border-t border-border p-5 sm:flex-row">
              <button
                type="button"
                onClick={handleCancel}
                disabled={saving || !shop}
                className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-border px-4 text-sm font-medium transition hover:bg-muted disabled:cursor-not-allowed disabled:opacity-50"
              >
                <RotateCcw className="h-4 w-4" />
                Cancel
              </button>

              <button
                type="submit"
                disabled={saving || !shop}
                className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-primary px-5 text-sm font-medium text-primary-foreground transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {saving ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Saving...
                  </>
                ) : (
                  <>
                    <Save className="h-4 w-4" />
                    Save Changes
                  </>
                )}
              </button>
            </div>
          </div>
        </form>

        {/* SYSTEM INFORMATION - READ ONLY */}
        {shop && (
          <div className="overflow-hidden rounded-2xl border border-border bg-card">
            <div className="border-b border-border p-5">
              <h2 className="font-semibold">Shop System Information</h2>

              <p className="mt-1 text-sm text-muted-foreground">
                These settings are managed by the system and cannot be changed
                here.
              </p>
            </div>

            <div className="divide-y divide-border">
              <div className="flex items-center justify-between gap-4 p-5">
                <div>
                  <p className="text-sm font-medium">Model Code Prefix</p>
                  <p className="text-xs text-muted-foreground">
                    Used when generating inventory model numbers.
                  </p>
                </div>

                <span className="rounded-lg bg-muted px-3 py-2 text-sm font-semibold">
                  {shop.model_code_prefix}
                </span>
              </div>

              <div className="flex items-center justify-between gap-4 p-5">
                <div>
                  <p className="text-sm font-medium">Printing</p>
                  <p className="text-xs text-muted-foreground">
                    Shop printing configuration.
                  </p>
                </div>

                <span
                  className={`rounded-full px-3 py-1 text-xs font-medium ${
                    shop.printing_enabled
                      ? "bg-green-500/10 text-green-600"
                      : "bg-muted text-muted-foreground"
                  }`}
                >
                  {shop.printing_enabled ? "Enabled" : "Disabled"}
                </span>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

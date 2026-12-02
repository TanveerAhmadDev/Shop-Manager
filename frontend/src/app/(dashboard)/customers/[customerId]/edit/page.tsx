"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  ArrowLeft,
  Users,
  Save,
  Loader2,
  User,
  Phone,
  Mail,
  MapPin,
} from "lucide-react";

import { apiRequest } from "@/lib/api";

interface CustomerFormData {
  customer_name: string;
  phone: string;
  email: string;
  address: string;
}

interface Customer {
  id: string;
  customer_name: string;
  phone: string | null;
  email: string | null;
  address: string | null;
}

interface CustomerResponse {
  success: boolean;
  message: string;
  data: Customer;
}

const inputClass =
  "w-full rounded-lg border border-border bg-background px-3 py-2.5 text-sm text-foreground outline-none transition placeholder:text-muted-foreground focus:border-primary focus:ring-2 focus:ring-primary/10";

const secondaryButtonClass =
  "inline-flex items-center justify-center gap-2 rounded-lg border border-border bg-background px-5 py-2.5 text-sm font-medium text-foreground transition hover:bg-accent";

export default function EditCustomerPage() {
  const params = useParams<{ customerId: string }>();
  const customerId = params.customerId;

  const router = useRouter();

  const [formData, setFormData] = useState<CustomerFormData>({
    customer_name: "",
    phone: "",
    email: "",
    address: "",
  });

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  // Load existing customer information.
  useEffect(() => {
    const fetchCustomer = async () => {
      try {
        setLoading(true);
        setError("");

        const response = await apiRequest<CustomerResponse>(
          `/customers/${customerId}`,
        );

        const customer = response.data;

        setFormData({
          customer_name: customer.customer_name || "",
          phone: customer.phone || "",
          email: customer.email || "",
          address: customer.address || "",
        });
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Failed to load customer.",
        );
      } finally {
        setLoading(false);
      }
    };

    if (customerId) {
      fetchCustomer();
    }
  }, [customerId]);

  // Update form fields.
  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>,
  ) => {
    const { name, value } = e.target;

    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  // Save updated customer information.
  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    setError("");

    if (!formData.customer_name.trim()) {
      setError("Customer name is required.");
      return;
    }

    try {
      setSaving(true);

      await apiRequest(`/customers/${customerId}`, {
        method: "PATCH",
        body: JSON.stringify({
          customer_name: formData.customer_name.trim(),
          phone: formData.phone.trim() || null,
          email: formData.email.trim() || null,
          address: formData.address.trim() || null,
        }),
      });

      router.push(`/customers/${customerId}`);
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to update customer.",
      );
    } finally {
      setSaving(false);
    }
  };

  // Loading skeleton.
  if (loading) {
    return (
      <div className="mx-auto max-w-3xl space-y-6">
        <div className="space-y-2">
          <div className="h-4 w-40 animate-pulse rounded bg-muted" />
          <div className="h-7 w-48 animate-pulse rounded bg-muted" />
          <div className="h-4 w-64 animate-pulse rounded bg-muted" />
        </div>

        <div className="space-y-6 rounded-xl border border-border bg-card p-5 sm:p-7">
          <div className="h-5 w-48 animate-pulse rounded bg-muted" />

          <div className="grid gap-5 sm:grid-cols-2">
            {Array.from({ length: 4 }).map((_, index) => (
              <div
                key={index}
                className={`space-y-2 ${
                  index === 0 || index === 3 ? "sm:col-span-2" : ""
                }`}
              >
                <div className="h-4 w-28 animate-pulse rounded bg-muted" />
                <div className="h-11 animate-pulse rounded-lg bg-muted" />
              </div>
            ))}
          </div>

          <div className="flex justify-end gap-3 border-t border-border pt-5">
            <div className="h-10 w-24 animate-pulse rounded-lg bg-muted" />
            <div className="h-10 w-36 animate-pulse rounded-lg bg-muted" />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      {/* Header */}
      <div>
        <Link
          href={`/customers/${customerId}`}
          className="mb-3 inline-flex items-center gap-2 text-sm text-muted-foreground transition hover:text-foreground"
        >
          <ArrowLeft size={16} />
          Back to Customer Details
        </Link>

        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <Users size={23} />
          </div>

          <div>
            <h1 className="text-2xl font-bold text-foreground">
              Edit Customer
            </h1>

            <p className="mt-1 text-sm text-muted-foreground">
              Update your customer's contact information.
            </p>
          </div>
        </div>
      </div>

      {/* Form */}
      <form
        onSubmit={handleSubmit}
        className="space-y-6 rounded-xl border border-border bg-card p-5 sm:p-7"
      >
        {/* Form heading */}
        <div className="flex items-center gap-3 border-b border-border pb-5">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-muted text-muted-foreground">
            <User size={20} />
          </div>

          <div>
            <h2 className="font-semibold text-foreground">
              Customer Information
            </h2>

            <p className="mt-1 text-sm text-muted-foreground">
              Make changes to the customer's details below.
            </p>
          </div>
        </div>

        <div className="grid gap-5 sm:grid-cols-2">
          {/* Customer Name */}
          <div className="sm:col-span-2">
            <label
              htmlFor="customer_name"
              className="mb-2 block text-sm font-medium text-foreground"
            >
              Customer Name <span className="text-destructive">*</span>
            </label>

            <div className="relative">
              <User
                size={17}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
              />

              <input
                id="customer_name"
                name="customer_name"
                value={formData.customer_name}
                onChange={handleChange}
                placeholder="Customer name"
                required
                maxLength={150}
                className={`${inputClass} pl-10`}
              />
            </div>
          </div>

          {/* Phone */}
          <div>
            <label
              htmlFor="phone"
              className="mb-2 block text-sm font-medium text-foreground"
            >
              Phone Number
            </label>

            <div className="relative">
              <Phone
                size={17}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
              />

              <input
                id="phone"
                name="phone"
                type="tel"
                value={formData.phone}
                onChange={handleChange}
                placeholder="03001234567"
                maxLength={30}
                className={`${inputClass} pl-10`}
              />
            </div>
          </div>

          {/* Email */}
          <div>
            <label
              htmlFor="email"
              className="mb-2 block text-sm font-medium text-foreground"
            >
              Email Address
            </label>

            <div className="relative">
              <Mail
                size={17}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
              />

              <input
                id="email"
                name="email"
                type="email"
                value={formData.email}
                onChange={handleChange}
                placeholder="customer@example.com"
                maxLength={150}
                className={`${inputClass} pl-10`}
              />
            </div>
          </div>

          {/* Address */}
          <div className="sm:col-span-2">
            <label
              htmlFor="address"
              className="mb-2 block text-sm font-medium text-foreground"
            >
              Address
            </label>

            <div className="relative">
              <MapPin
                size={17}
                className="absolute left-3 top-3 text-muted-foreground"
              />

              <textarea
                id="address"
                name="address"
                value={formData.address}
                onChange={handleChange}
                placeholder="Enter customer address..."
                rows={3}
                maxLength={500}
                className={`${inputClass} resize-none pl-10`}
              />
            </div>
          </div>
        </div>

        {/* Error */}
        {error && (
          <div className="rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
            {error}
          </div>
        )}

        {/* Actions */}
        <div className="flex flex-col-reverse gap-3 border-t border-border pt-5 sm:flex-row sm:justify-end">
          <Link
            href={`/customers/${customerId}`}
            className={secondaryButtonClass}
          >
            Cancel
          </Link>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {saving ? (
              <>
                <Loader2 size={16} className="animate-spin" />
                Updating...
              </>
            ) : (
              <>
                <Save size={16} />
                Update Customer
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  );
}

"use client";

import Link from "next/link";
import {
  UserRound,
  Store,
  Printer,
  Users,
  CreditCard,
  Wifi,
  ChevronRight,
} from "lucide-react";

import SettingsSidebar from "@/components/settings/settings-sidebar";
import { useLanguage } from "@/context/language-context";

const settingsSections = [
  {
    title: "My Preferences",
    urduTitle: "میری ترجیحات",
    description: "Manage your appearance and sound preferences.",
    urduDescription: "اپنی ظاہری شکل اور آواز کی ترجیحات منظم کریں۔",
    href: "/settings/preferences",
    icon: UserRound,
  },
  {
    title: "Shop Information",
    urduTitle: "دکان کی معلومات",
    description: "Update your shop name, address and contact details.",
    urduDescription: "دکان کا نام، پتہ اور رابطے کی معلومات تبدیل کریں۔",
    href: "/settings/shop",
    icon: Store,
  },
  {
    title: "Printing & Invoices",
    urduTitle: "پرنٹنگ اور بل",
    description: "Manage invoice layout and printing preferences.",
    urduDescription: "بل کے ڈیزائن اور پرنٹنگ کی ترجیحات تبدیل کریں۔",
    href: "/settings/printing",
    icon: Printer,
  },
  {
    title: "Team & Permissions",
    urduTitle: "ٹیم اور اجازتیں",
    description: "Manage your team members and their access.",
    urduDescription: "اپنی ٹیم اور ان کی رسائی کو منظم کریں۔",
    href: "/settings/team",
    icon: Users,
  },
  {
    title: "Subscription & Billing",
    urduTitle: "سبسکرپشن اور ادائیگی",
    description: "View your subscription plan and payment history.",
    urduDescription: "اپنا سبسکرپشن پلان اور ادائیگیوں کی تاریخ دیکھیں۔",
    href: "/subscription",
    icon: CreditCard,
  },
  {
    title: "Offline & Synchronization",
    urduTitle: "آف لائن اور سنکرونائزیشن",
    description: "View connection and synchronization information.",
    urduDescription: "انٹرنیٹ کنکشن اور ڈیٹا سنکرونائزیشن کی معلومات دیکھیں۔",
    href: "/settings/offline",
    icon: Wifi,
  },
];

export default function SettingsPage() {
  const { isUrdu } = useLanguage();

  return (
    <div className="">
      <div className="flex flex-col gap-6 lg:flex-row">
        <SettingsSidebar />

        <main className="min-w-0 flex-1">
          <div className="rounded-xl border bg-card">
            <div className="border-b p-5">
              <h2 className="font-semibold">
                {isUrdu ? "تمام ترتیبات" : "All settings"}
              </h2>

              <p className="mt-1 text-sm text-muted-foreground">
                {isUrdu
                  ? "وہ سیکشن منتخب کریں جس میں آپ تبدیلی کرنا چاہتے ہیں۔"
                  : "Choose a section to manage its settings."}
              </p>
            </div>

            <div className="divide-y">
              {settingsSections.map((section) => {
                const Icon = section.icon;

                return (
                  <Link
                    key={section.href}
                    href={section.href}
                    className="group flex items-center gap-4 p-5 transition hover:bg-muted/50"
                  >
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                      <Icon size={20} />
                    </div>

                    <div className="min-w-0 flex-1">
                      <h3 className="text-sm font-semibold">
                        {isUrdu ? section.urduTitle : section.title}
                      </h3>

                      <p className="mt-1 text-sm text-muted-foreground">
                        {isUrdu ? section.urduDescription : section.description}
                      </p>
                    </div>

                    <ChevronRight
                      size={18}
                      className={`shrink-0 text-muted-foreground transition group-hover:text-primary ${
                        isUrdu ? "rotate-180" : ""
                      }`}
                    />
                  </Link>
                );
              })}
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}

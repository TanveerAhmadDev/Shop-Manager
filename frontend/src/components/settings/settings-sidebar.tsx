"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  UserRound,
  Store,
  Printer,
  Users,
  CreditCard,
  Wifi,
} from "lucide-react";
import { useLanguage } from "@/context/language-context";

const settingsLinks = [
  {
    title: "My Preferences",
    urduTitle: "میری ترجیحات",
    href: "/settings/preferences",
    icon: UserRound,
  },
  {
    title: "Shop Information",
    urduTitle: "دکان کی معلومات",
    href: "/settings/shop",
    icon: Store,
    ownerOnly: true,
  },
  {
    title: "Printing & Invoices",
    urduTitle: "پرنٹنگ اور بل",
    href: "/settings/printing",
    icon: Printer,
    ownerOnly: true,
  },
  {
    title: "Team & Permissions",
    urduTitle: "ٹیم اور اجازتیں",
    href: "/settings/team",
    icon: Users,
    ownerOnly: true,
  },
  {
    title: "Subscription & Billing",
    urduTitle: "سبسکرپشن اور ادائیگی",
    href: "/subscription",
    icon: CreditCard,
    ownerOnly: true,
  },
  {
    title: "Offline & Synchronization",
    urduTitle: "آف لائن اور سنکرونائزیشن",
    href: "/settings/offline",
    icon: Wifi,
  },
];

interface SettingsSidebarProps {
  isOwner?: boolean;
}

export default function SettingsSidebar({
  isOwner = true,
}: SettingsSidebarProps) {
  const pathname = usePathname();
  const { isUrdu } = useLanguage();

  const visibleLinks = settingsLinks.filter(
    (item) => !item.ownerOnly || isOwner,
  );

  return (
    <aside className="w-full shrink-0 rounded-xl border bg-card p-3 lg:w-64">
      <h2 className="px-3 py-3 text-sm font-semibold text-muted-foreground">
        {isUrdu ? "ترتیبات" : "Settings"}
      </h2>

      <nav className="space-y-1">
        {visibleLinks.map((item) => {
          const Icon = item.icon;
          const active = pathname === item.href;

          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex items-center gap-3 rounded-lg px-3 py-3 text-sm font-medium transition-colors ${
                active
                  ? "bg-primary/10 text-primary"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground"
              }`}
            >
              <Icon size={18} />

              <span className="flex-1">
                {isUrdu ? item.urduTitle : item.title}
              </span>
            </Link>
          );
        })}
      </nav>
    </aside>
  );
}

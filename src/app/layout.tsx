import type { Metadata } from "next";
import { Inter } from "next/font/google";
import { NuqsAdapter } from "nuqs/adapters/next/app";

import { SiteHeader } from "@/components/layout/site-header";
import { Toaster } from "@/components/ui/sonner";
import { getSiteUrl } from "@/lib/env";

import "./globals.css";

const inter = Inter({
  subsets: ["latin", "cyrillic"],
  variable: "--font-sans",
});

export const metadata: Metadata = {
  metadataBase: new URL(getSiteUrl()),
  title: {
    default: "AsiaFlat — аренда жилья на Пхукете",
    template: "%s — AsiaFlat",
  },
  description:
    "Каталог квартир, вилл и домов в аренду на Пхукете: цены в рублях, фото, районы и заявка менеджеру.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ru" className={inter.variable}>
      <body className="min-h-screen bg-background font-sans text-foreground antialiased">
        <NuqsAdapter>
          <SiteHeader />
          {children}
          <Toaster />
        </NuqsAdapter>
      </body>
    </html>
  );
}

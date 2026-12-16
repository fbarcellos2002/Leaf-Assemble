import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "Leaf Assemble",
    template: "%s · Leaf Assemble",
  },
  description:
    "Controle de estoque real de peças de computador e planejamento inteligente de montagens.",
  applicationName: "Leaf Assemble",
  icons: { icon: "/brand/leaf-assemble-icon.jpg" },
};

export const viewport: Viewport = {
  themeColor: "#f5f7f6",
  colorScheme: "light dark",
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="pt-BR" className="h-full antialiased">
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}

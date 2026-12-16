import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "Leaf Assemble",
    template: "%s · Leaf Assemble",
  },
  description:
    "Controle de estoque real de peças de computador e montagem de workstations.",
  applicationName: "Leaf Assemble",
  icons: { icon: "/brand/leaf-assemble-icon.jpg" },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f5f7f6" },
    { media: "(prefers-color-scheme: dark)", color: "#0c1310" },
  ],
  colorScheme: "light dark",
};

const themeInitScript = `(function(){try{if(localStorage.getItem("leaf-theme")==="dark"){document.documentElement.dataset.theme="dark";}}catch(e){}})();`;

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="pt-BR" className="h-full antialiased" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}

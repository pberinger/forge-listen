import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Scripture Listening Guide",
  description: "The 2026 and 2027 Forge Listening Guides.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}

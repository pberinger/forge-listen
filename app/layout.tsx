import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Scripture Listening Guide",
  description: "The 2026 Forge Listening Guide and an unofficial 2027 community continuation.",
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

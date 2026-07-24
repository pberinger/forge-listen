import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Forge Listening Guide",
  description: "A low-friction Scripture listening companion.",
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

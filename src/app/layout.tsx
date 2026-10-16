import type { Metadata, Viewport } from "next";
import { Geist, Noto_Sans_Ethiopic } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

// Renders Amharic (Ge'ez script) text cleanly on every device.
const ethiopic = Noto_Sans_Ethiopic({
  variable: "--font-ethiopic",
  subsets: ["ethiopic"],
});

export const metadata: Metadata = {
  title: "TradeEthiopia Staff Assistant",
  description: "Personal AI assistants for TradeEthiopia Group staff",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: "#0b1f3a",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${geistSans.variable} ${ethiopic.variable} h-full antialiased`}>
      <body className="min-h-full">{children}</body>
    </html>
  );
}

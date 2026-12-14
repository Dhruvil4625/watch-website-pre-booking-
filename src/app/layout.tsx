import type { Metadata, Viewport } from "next";
import { Cormorant_Garamond, JetBrains_Mono, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";

const gtcSans = Plus_Jakarta_Sans({
  variable: "--font-gtc-sans",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  display: "swap",
});

const gtcDisplay = Cormorant_Garamond({
  variable: "--font-gtc-display",
  style: ["normal", "italic"],
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  display: "swap",
});

const gtcMono = JetBrains_Mono({
  variable: "--font-gtc-mono",
  subsets: ["latin"],
  weight: ["400", "500"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "GTC — Gujarat Time Watch Company | Pre-booking",
  description:
    "Explore Gujarat Time Watch Company’s pre-booking preview against a panoramic Gujarat landscape.",
};

export const viewport: Viewport = {
  themeColor: "#151414",
  interactiveWidget: "resizes-content",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${gtcSans.variable} ${gtcDisplay.variable} ${gtcMono.variable} h-full`}
    >
      <body className="min-h-full bg-[#0b0e18] text-[#f4f1ea] antialiased">
        {children}
      </body>
    </html>
  );
}

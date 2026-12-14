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
  title: "GTC — Gujarat Time Watch Company | Pre-Order Reservation",
  description:
    "Reserve your place in the next chapter of GTC (Gujarat Time Watch Company). Configure your expression, finish, and wrist fit.",
};

export const viewport: Viewport = {
  themeColor: "#0b0e18",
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

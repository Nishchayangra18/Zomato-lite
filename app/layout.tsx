import type { Metadata, Viewport } from "next";
import { Figtree } from "next/font/google";
import "./globals.css";

const figtree = Figtree({ subsets: ["latin"], variable: "--font-figtree" });

export const metadata: Metadata = {
  title: { default: "Zomato Lite", template: "%s · Zomato Lite" },
  description: "Restaurant reviews that help you decide what to order.",
};
export const viewport: Viewport = { themeColor: "#ffffff" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-IN" className={figtree.variable}>
      <body>
        {children}
        <footer className="footer">Built with Next.js, Neon and Vercel</footer>
      </body>
    </html>
  );
}

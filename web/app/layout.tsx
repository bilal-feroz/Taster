import type { Metadata, Viewport } from "next";
import { IBM_Plex_Mono, IBM_Plex_Sans, Source_Serif_4 } from "next/font/google";
import Link from "next/link";
import "./globals.css";

const sans = IBM_Plex_Sans({ subsets: ["latin"], weight: ["400", "500", "600"], variable: "--font-sans" });
const mono = IBM_Plex_Mono({ subsets: ["latin"], weight: ["400", "600"], variable: "--font-mono" });
const serif = Source_Serif_4({ subsets: ["latin"], weight: ["600"], variable: "--font-serif" });

export const metadata: Metadata = {
  title: "Taster",
  description: "Taste every Gno transaction before you sign it: the source it runs, the realms it crosses, what leaves and what arrives.",
};

export const viewport: Viewport = { themeColor: "#F3EFE6" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${sans.variable} ${mono.variable} ${serif.variable}`}>
      <body>
        <div className="frame">
          <header className="masthead">
            <Link href="/" className="wordmark">
              Taster
            </Link>
            <span className="label">onyx-1 · nothing is signed or sent</span>
          </header>
          <main>{children}</main>
        </div>
      </body>
    </html>
  );
}

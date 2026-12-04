import "../styles/globals.css";
import type { AppProps } from "next/app";
import { SessionProvider } from "next-auth/react";
import { useRouter } from "next/router";
import { Inter } from "next/font/google";
import LocationSharer from "@/components/LocationSharer";

// Self-hosted at build time by Next.js (no runtime request to Google).
const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });

const AUTH_PAGES = ["/login"];

export default function App({ Component, pageProps: { session, ...pageProps } }: AppProps) {
  const router = useRouter();
  const isAuthPage = AUTH_PAGES.includes(router.pathname);

  return (
    <SessionProvider session={session}>
      <div className={`${inter.variable} font-sans`}>
        {!isAuthPage && <LocationSharer />}
        <Component {...pageProps} />
      </div>
    </SessionProvider>
  );
}

import type { Metadata } from "next";
import { Suspense } from "react";
import { Geist, Geist_Mono } from "next/font/google";
import { Nav } from "@/components/nav";
import { ToastProvider } from "@/components/toast";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Central T",
  description: "Manajemen data anggota Central T",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="id"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <a href="#konten" className="skip-link">
          Lewati ke konten
        </a>
        <ToastProvider>
          <Suspense fallback={<div className="h-[52px] border-b border-line bg-paper" />}>
            <Nav />
          </Suspense>
          <main
            id="konten"
            tabIndex={-1}
            className="mx-auto w-full max-w-[1400px] flex-1 px-4 py-4 focus:outline-none"
          >
            {children}
          </main>
        </ToastProvider>
      </body>
    </html>
  );
}

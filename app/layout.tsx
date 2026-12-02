import type { Metadata } from "next";
import { Yeseva_One, Nunito } from "next/font/google";
import Nav from "@/components/nav";
import SnowCanvas from "@/components/snow-canvas";
import "./globals.css";

const yesevaOne = Yeseva_One({
  variable: "--font-yeseva",
  subsets: ["latin", "cyrillic"],
  weight: "400",
});

const nunito = Nunito({
  variable: "--font-nunito",
  subsets: ["latin", "cyrillic"],
});

export const metadata: Metadata = {
  title: "Тайный офис Санты — корпоративный Secret Santa",
  description: "Новогодняя игра Secret Santa для нашей компании: жеребьёвка, адвент-календарь, деревня и угадай своего Санту.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ru" className={`${yesevaOne.variable} ${nunito.variable} h-full`}>
      <body className="relative min-h-full bg-starry antialiased">
        <SnowCanvas />
        <div className="relative z-20 flex min-h-full flex-col">
          <Nav />
          <main className="flex-1">{children}</main>
          <footer className="mt-16 border-t border-white/10 px-4 py-6 text-center text-xs text-snow-200/50">
            Санта шалит, но RLS не дремлет 🎁 · Тайный офис Санты, {new Date().getFullYear()}
          </footer>
        </div>
      </body>
    </html>
  );
}

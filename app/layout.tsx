import type { Metadata } from "next";
import { Yeseva_One, Nunito, Shantell_Sans } from "next/font/google";
import Nav from "@/components/nav";
import SnowCanvas from "@/components/snow-canvas";
import FestiveBackdrop from "@/components/festive-backdrop";
import HangingOrnaments from "@/components/hanging-ornaments";
import CandyLetters from "@/components/candy-letters";
import "./globals.css";

const yesevaOne = Yeseva_One({
  variable: "--font-yeseva",
  subsets: ["latin", "cyrillic"],
  weight: "400",
});

// Рисованный шрифт для главных заголовков (SIL OFL, есть кириллица).
const shantell = Shantell_Sans({
  variable: "--font-cartoon",
  subsets: ["latin", "cyrillic"],
  axes: ["BNCE", "INFM"],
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
    <html lang="ru" className={`${yesevaOne.variable} ${nunito.variable} ${shantell.variable} h-full`}>
      <body className="relative min-h-full antialiased">
        <FestiveBackdrop />
        <SnowCanvas />
        <HangingOrnaments />
        <CandyLetters />
        <div className="relative z-20 flex min-h-full flex-col">
          <Nav />
          <main className="flex-1">{children}</main>
          <footer className="relative mt-16 border-t border-white/10 bg-night-950/60 px-4 py-6 backdrop-blur-sm text-center text-xs text-snow-200/50">
            <span aria-hidden="true" className="mb-2 block text-base tracking-[0.5em]">🎄⛄🎁❄️🦌🔔🎄</span>
            Санта шалит, но RLS не дремлет 🎁 · Тайный офис Санты, {new Date().getFullYear()}
          </footer>
        </div>
      </body>
    </html>
  );
}

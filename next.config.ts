import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // `npm run dev` по умолчанию отдаёт свои скрипты только на localhost: при
  // открытии сайта по IP страница не «оживает» (форма входа уходит на /login?).
  // Адреса, по которым коллеги открывают dev-сервер, перечисляются через
  // запятую в DEV_ALLOWED_ORIGINS (.env.local), чтобы не хранить их в git.
  // На production-сборку (`next build && next start`) это не влияет.
  allowedDevOrigins: [
    ...(process.env.DEV_ALLOWED_ORIGINS ?? "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean),
  ],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;

import { redirect } from "next/navigation";

// «Мой подопечный» переехал в профиль (скрыт за кнопкой, чтобы никто случайно
// не подсмотрел). Старый адрес оставлен для закладок и ссылок.
export default function MyGifteePage() {
  redirect("/profile#giftee");
}

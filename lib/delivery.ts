/** Статус вручения подарка по паре — ведёт админ (assignments.delivery_status). */
export const DELIVERY_STATUSES = ["none", "notified", "confirmed", "gift_given"] as const;
export type DeliveryStatus = (typeof DELIVERY_STATUSES)[number];

export const DELIVERY_LABELS: Record<DeliveryStatus, string> = {
  none: "Не уведомлён",
  notified: "Получил уведомление",
  confirmed: "Подтвердил",
  gift_given: "Отдал подарок 🎁",
};

/** Ручные типы строк БД — соответствуют supabase/migrations. Используются при чтении данных на клиенте и сервере. */

export type Role = "participant" | "admin";

export type GiftStatus = "not_started" | "bought" | "wrapped" | "ready";

export type Profile = {
  id: string;
  email: string;
  first_name: string | null;
  last_name: string | null;
  department: string | null;
  wishes: string | null;
  dont_gift: string | null;
  message_to_santa: string | null;
  role: Role;
  is_participant: boolean;
  is_active: boolean;
  created_at: string;
  updated_at: string;
};

export type EventState = {
  singleton: true;
  draw_generation: number;
  draw_status: "not_run" | "run";
  santas_revealed: boolean;
  revealed_at: string | null;
  updated_at: string;
};

export type Assignment = {
  id: string;
  draw_generation: number;
  santa_id: string;
  giftee_id: string;
  status: GiftStatus;
  created_at: string;
  updated_at: string;
};

export type GifteeView = {
  giftee_id: string;
  first_name: string | null;
  last_name: string | null;
  department: string | null;
  wishes: string | null;
  dont_gift: string | null;
  message_to_santa: string | null;
  status: GiftStatus;
};

export type Hint = {
  id: string;
  draw_generation: number;
  santa_id: string;
  giftee_id: string;
  text: string;
  created_at: string;
};

export type MyHint = {
  text: string;
  created_at: string;
};

export type Guess = {
  giftee_id: string;
  draw_generation: number;
  guessed_santa_id: string;
  updated_at: string;
};

export type MyResult = {
  real_santa_id: string;
  real_santa_name: string;
  matched: boolean;
};

export type AdventDayType = "task" | "riddle";

export type AdventDay = {
  day_number: number;
  type: AdventDayType;
  title: string;
  content: string;
  points_value: number;
};

export type AdventProgress = {
  user_id: string;
  day_number: number;
  completed: boolean;
  points_awarded: number;
  attempts: number;
  completed_at: string | null;
};

export type VillageHouse = {
  id: string;
  first_name: string | null;
  last_name: string | null;
  department: string | null;
  advent_points: number;
  gift_status: GiftStatus | null;
};

export type Stats = {
  participant_count: number;
  department_breakdown: Record<string, number>;
  pct_gifts_ready: number;
  hints_sent_count: number;
  guesses_made_count: number;
};

export type LeaderboardEntry = {
  first_name: string | null;
  last_name: string | null;
  points: number;
};

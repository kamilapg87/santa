# 🎄 Santa's Secret Office — Тайный офис Санты

Новогодний корпоративный Secret Santa: регистрация, тайная жеребьёвка,
адвент-календарь, «Угадай своего Санту» и новогодняя деревня.

Интерфейс полностью на русском. Часовой пояс — **Asia/Tashkent**.
Бюджет подарка — **250 000 сум**.

## Стек

- **Next.js 16** (App Router, TypeScript) + Tailwind CSS 4
- **Supabase**: Postgres + Auth (вход по email magic link) + Row Level Security
- Деплой: **Vercel** (приложение) + **GitHub** (код)

## Секретность — как это устроено

- Пары `santa → giftee` хранятся в таблице `assignments`, закрытой RLS: участник
  может прочитать только строку, где `santa_id = auth.uid()`. Узнать, кто его
  собственный Санта, можно только после того, как админ нажмёт «Раскрыть всех
  Сант» (флаг `event_state.santas_revealed`).
- Жеребьёвка выполняется **на сервере** (route handler с обычной сессией
  админа) и повторно валидируется внутри Postgres-функции `apply_draw()`:
  проверяется, что пары образуют один цикл на N участников (⇒ никто не дарит
  себе и нет пар A↔B).
- Анонимные подсказки (`hints`) хранят автора (`santa_id`) только для лимита
  «не больше 5», но получателю текст отдаётся через функцию `get_my_hints()`,
  которая никогда не возвращает `santa_id`.
- Ответы на загадки адвента (`advent_days.correct_answer`) недоступны клиенту
  даже на уровне колонки — проверка идёт через серверную функцию
  `submit_riddle_guess()`.
- Все проверки выше прогнаны на реальной локальной базе (`npm run test:rls`),
  не только «на бумаге».

Подробный разбор схемы и RLS-политик — комментарии в файлах
`supabase/migrations/*.sql`.

## Быстрый старт (локально)

### 1. Установите Supabase CLI и Docker

Нужен [Docker](https://www.docker.com/) (для локального стека Supabase) —
достаточно Docker Desktop, запущенного перед следующими командами.

```bash
npm install
npx supabase init   # если ещё не инициализировано — в проекте уже есть supabase/
npx supabase start
```

Команда поднимет локальный Postgres, Auth, Studio и **применит все миграции
из `supabase/migrations/` и контент адвент-календаря из `supabase/seed.sql`
автоматически**. В конце вывода будут `API_URL`, `ANON_KEY`, `SERVICE_ROLE_KEY`
— скопируйте их.

### 2. Настройте переменные окружения

```bash
cp .env.example .env.local
```

Впишите в `.env.local` значения из вывода `supabase start`:

```
NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321
NEXT_PUBLIC_SUPABASE_ANON_KEY=<ANON_KEY из вывода>
SUPABASE_SERVICE_ROLE_KEY=<SERVICE_ROLE_KEY из вывода>
```

### 3. Запустите приложение

```bash
npm run dev
```

Откройте http://localhost:3000. Магические письма для входа **не уходят на
реальную почту** — локальный Supabase перехватывает их в Mailpit:
http://127.0.0.1:54324.

### 4. Сделайте себя админом

После первого входа по magic link у вас появится строка в `profiles`.
Назначьте себе роль admin через Supabase Studio (http://127.0.0.1:54323 →
Table Editor → `profiles`) или SQL editor:

```sql
update public.profiles set role = 'admin' where email = 'you@company.com';
```

Это единственный способ назначить админа — колонка `role` закрыта от записи
из приложения (в том числе для самих админов), чтобы никто не мог выдать
себе права через баг в UI.

### 5. (опционально) Реальная отправка писем локально

По умолчанию `auth.email.smtp.enabled = false` в `supabase/config.jsonc` —
локально magic-ссылки ловит Mailpit (http://127.0.0.1:54324), это удобно для
разработки и не требует настоящих SMTP-кредов.

Если хотите, чтобы письма реально уходили даже локально: заполните
`supabase/.env` (скопируйте из `supabase/.env.example`, файл не коммитится)
настоящими данными вашего SMTP-провайдера, поставьте
`"enabled": true` в `supabase/config.jsonc` → `auth.email.smtp` и перезапустите
стек:

```bash
npx supabase stop
npx supabase start
```

Пока `supabase/.env` пуст, а `enabled: true` — отправка писем (в том числе
при обычном входе) будет падать с ошибкой 500 «Error sending magic link
email». Если это произошло без явного намерения — верните `enabled: false`.

## Разворачиваем на реальном проекте Supabase

### 1. Создайте проект Supabase

На https://supabase.com/dashboard создайте новый проект (выберите регион
ближе к Ташкенту, например Singapore). Сохраните пароль БД.

### 2. Примените миграции

Вариант А — через CLI (рекомендуется):

```bash
npx supabase login
npx supabase link --project-ref <ваш-project-ref>
npx supabase db push
```

Вариант Б — вручную: откройте SQL Editor в Supabase Dashboard и выполните
файлы из `supabase/migrations/` **по порядку (0001 → 0010)**.

### 3. Заполните адвент-календарь

`supabase/seed.sql` содержит готовые тексты и ответы на 31 день. Это не
обычная миграция (она не применяется автоматически на хостинге) — выполните
её содержимое один раз через SQL Editor. Файл содержит ответы на загадки в
открытом виде: если репозиторий публичный, не коммитьте изменения в этот файл
с настоящими ответами — либо держите репозиторий приватным, либо переносите
правки через SQL Editor напрямую.

### 4. Настройте Auth

В Supabase Dashboard → Authentication → Providers убедитесь, что включён
Email-провайдер с magic link (OTP). В Authentication → URL Configuration
добавьте:

- Site URL: `https://<ваш-домен>.vercel.app`
- Redirect URLs: `https://<ваш-домен>.vercel.app/auth/callback`,
  `http://localhost:3000/auth/callback` (для локальной разработки)

### 5. Настройте реальную отправку писем (SMTP)

Бесплатный встроенный email-сервис Supabase сильно ограничен по лимитам и
не предназначен для прода — для реального использования нужен свой SMTP
(SendGrid, Postmark, Mailgun, Amazon SES, корпоративный релей — подойдёт
любой).

Вариант А — через Dashboard (проще для одного проекта): Authentication →
Emails → SMTP Settings → включите Custom SMTP и впишите те же значения, что
и в `supabase/.env.example` (host, порт, user, pass, sender email/name).

Вариант Б — через CLI, тем же `supabase/config.jsonc`, что и локально
(удобно, если хотите держать настройки в репозитории и применять `config
push` после каждого деплоя):

```bash
# заполните supabase/.env реальными кредами и поставьте
# "enabled": true у auth.email.smtp в supabase/config.jsonc, затем:
npx supabase link --project-ref <ваш-project-ref>
npx supabase config push
```

Без этого шага приложение будет работать, но вход по magic link не будет
отправлять письма на реальной почте (на бесплатном лимите Supabase это и
так сильно ограничено).

### 6. Переменные окружения

Скопируйте `NEXT_PUBLIC_SUPABASE_URL` и `NEXT_PUBLIC_SUPABASE_ANON_KEY` из
Project Settings → API. `SUPABASE_SERVICE_ROLE_KEY` оттуда же нужен только
для `npm run test:rls` — в самом приложении service role не используется.

### 7. Задеплойте на Vercel

```bash
git init   # если ещё не git-репозиторий
git add .
git commit -m "Initial commit"
```

Создайте репозиторий на GitHub и запушьте код, затем на https://vercel.com:

1. Import Project → выберите ваш GitHub-репозиторий.
2. В Environment Variables добавьте `NEXT_PUBLIC_SUPABASE_URL` и
   `NEXT_PUBLIC_SUPABASE_ANON_KEY` (Production + Preview).
3. Deploy.

После первого деплоя обновите Site URL/Redirect URLs в Supabase на реальный
домен Vercel (шаг 4), иначе magic-ссылки будут вести на localhost.

### 8. Назначьте первого админа

Так же, как в шаге 4 локального запуска — через SQL Editor на реальном
проекте, после того как нужный человек хотя бы раз вошёл по magic link.

## Запуск жеребьёвки

1. Минимум **3 участника** должны заполнить анкету на `/profile`.
2. Админ открывает `/admin` → «Запустить жеребьёвку». Алгоритм строит
   случайную перестановку в один цикл (никто не дарит себе, нет пар A↔B) и
   проверяет это ещё раз на сервере перед записью.
3. Жеребьёвку можно пересобрать сколько угодно раз, пока не нажата кнопка
   «Раскрыть всех Сант» — после этого пересборка заблокирована.
4. «Раскрыть всех Сант» — отдельная кнопка. Она нужна для экрана «Угадай
   своего Санту»: до неё никто (включая админа) не видит обратное
   соответствие giftee → santa.

## Тесты

```bash
npm run test       # юнит-тест алгоритма жеребьёвки (vitest, без БД)
npm run test:rls   # интеграционная проверка RLS на реальной базе
```

`test:rls` требует запущенного `npx supabase start` и переменных окружения
(`NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`) — он создаёт
трёх временных пользователей, проводит жеребьёвку и убеждается, что:

- обычный участник не может прочитать чужую пару (ни до, ни после раскрытия);
- автор анонимной подсказки не виден получателю;
- ответы на загадки адвента не отдаются клиенту.

Скрипт оставляет тестовых пользователей в базе — используйте
`npx supabase db reset` после прогона на локальной БД.

## Структура проекта

```
app/
  page.tsx                 — главная (снег, гирлянда, обратный отсчёт)
  login/                   — вход по magic link
  auth/callback/           — обмен кода на сессию
  profile/                 — анкета участника (до жеребьёвки)
  my-giftee/                — мой подопечный + статус подготовки подарка
  advent/                  — адвент-календарь
  guess-santa/             — подсказки, догадка, раскрытие
  village/                 — новогодняя деревня (SVG)
  stats/                   — статистика
  admin/                   — жеребьёвка, раскрытие, участники
components/                — Snow, Garland, Countdown, House, PineTree, Nav…
lib/
  supabase/                — клиенты (browser/server/proxy) и типы
  draw.ts                  — алгоритм жеребьёвки (та же логика, что в apply_draw)
  time.ts                  — время по Ташкенту (UTC+5, без перехода на летнее)
supabase/
  migrations/              — 10 миграций: таблицы, RLS, функции
  seed.sql                 — контент адвент-календаря (не коммитить с реальными
                              ответами в публичный репозиторий)
  config.jsonc             — конфиг CLI, включая auth.email.smtp
  .env.example             — шаблон для supabase/.env (SMTP-креды, не коммитится)
tests/draw.test.ts         — юнит-тест алгоритма
scripts/rls-check.ts       — интеграционная проверка RLS
```

## Известные ограничения

- Рассчитано на **одно событие на один деплой** (один год). Для повторного
  использования в следующем декабре нужен ручной сброс: очистить
  `assignments`/`hints`/`guesses`/`advent_progress`, сбросить `event_state`,
  очистить анкеты участников.
- Минимум **3 участника** для жеребьёвки — при двух участниках невозможно
  одновременно избежать самоподарка и пары A↔B.

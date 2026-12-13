# Тестовая почта HR ДНК

Письма отправляются от `HR ДНК <no-reply@mail.hrdnk.ru>`. В пилоте допускаются вымышленные аккаунты. Для доставки нужен точный список выделенных для тестирования адресов. Адреса `@example.test` подходят для локальной разработки с Mailpit.

## Провайдер

Resend Free включает один домен и лимиты до 100 писем в день и 3 000 в месяц. Входящие и исходящие письма расходуют общую квоту. Для двух тестовых получателей можно использовать два адреса в выделенном приватном контуре. Если доступен Resend Receiving, используйте два вымышленных адреса на выделенном домене `<id>.resend.app` и проверяйте письма во вкладке Receiving. [Тариф Resend](https://resend.com/pricing) · [Входящие письма Resend](https://resend.com/guides/email/custom-domain-email-without-mailbox)

Resend поддерживает прямое подключение SMTP к Supabase. Для закрытого пилота используется подписанный Send Email Hook с Resend API: Supabase Auth инициирует письма смены адреса до записи ожидающего адреса в `auth.users`. Hook проверяет **оба** адреса до вызова поставщика, а база независимо проверяет смену адреса. При включённом Hook Supabase не отправляет эти письма через SMTP. [Прямое подключение SMTP](https://resend.com/docs/send-with-supabase-smtp) · [Send Email Hook](https://supabase.com/docs/guides/auth/auth-hooks/send-email-hook) · [Порядок отправки в Supabase Auth](https://github.com/supabase/auth/blob/master/internal/api/mail.go)

Бесплатная альтернатива — Brevo Free с транзакционными письмами до 300 в день, если аккаунт и домен получили право отправки. Для перехода замените отправку в Hook на Brevo Transactional API, затем повторите приёмку и используйте DNS-значения Brevo. [Транзакционные письма Brevo](https://www.brevo.com/products/transactional-email/) · [Подтверждение домена Brevo](https://help.brevo.com/hc/en-us/articles/12163873383186-Authenticate-your-domain-with-Brevo-Brevo-code-DKIM-DMARC)

## DNS в REG.RU

Во вкладке [Domains](https://resend.com/domains) добавьте **`mail.hrdnk.ru`** и включите отправку. Откройте в REG.RU домен `hrdnk.ru` → **DNS-серверы и управление зоной** → **Ресурсные записи**. Имена в колонке «Имя в REG.RU» относительны к `hrdnk.ru`.

| Назначение | Тип | Имя в REG.RU с настройками Resend по умолчанию | Значение |
| --- | --- | --- | --- |
| DKIM | TXT | `resend._domainkey.mail` | Точное значение `p=…` из карточки домена Resend |
| Обработка возвратов | MX | `send.mail` | MX из карточки Resend с приоритетом из карточки, обычно `10` |
| SPF для возвратов | TXT | `send.mail` | SPF из карточки Resend |

Если Resend покажет другой Return-Path, используйте показанные имена. DKIM и MX зависят от созданного в Resend домена и выбранного региона. После добавления записей выполните **Verify DNS Records**. Для задачи достаточно включить отправку. Входящая тестовая почта может использовать домен Resend, поэтому корневой MX `hrdnk.ru` для неё не нужен. Существующие A/AAAA, CNAME, MX, SPF и DMARC сверяйте по конкретному имени записи, для Root и `www` правок не требуется. [DNS REG.RU](https://help.reg.ru/support/dns-servery-i-nastroyka-zony/nastroyka-resursnykh-zapisey-dns/nastroyka-resursnykh-zapisey-v-lichnom-kabinete) · [Домены Resend](https://resend.com/docs/dashboard/domains/introduction)

## Настройка проектов

1. Владелец входит в Resend Free. После подтверждения домена создаёт [API key](https://resend.com/api-keys) с правом **Sending access** для `mail.hrdnk.ru`. На домене выключает отслеживание открытий и переходов.
2. В [Vercel → hrdnk → Environment Variables](https://vercel.com/dadadaarturs-projects/hrdnk/settings/environment-variables) добавляет ключ как `HRDNK_RESEND_API_KEY`, **Sensitive**, только **Production**. Ключ вводится в панель, без передачи через чат или репозиторий.
3. В [Supabase → hrdnk → Authentication → Auth Hooks](https://supabase.com/dashboard/project/qmugcyhfjwmlrvyxvkrj/auth/hooks) готовит **Send Email Hook** типа **HTTPS** с URL `https://hrdnk.ru/api/auth/mail`. Общий секрет hook в форме `v1,whsec_…` сохраняет в Vercel как `HRDNK_AUTH_MAIL_HOOK_SECRET`, **Sensitive**, только **Production**, и в настройках самого Hook. Включение выполняется после шага 4.
4. Добавляет два точных тестовых адреса в `HRDNK_PILOT_MAIL_RECIPIENTS` через запятую, без масок. Дублирует этот список в `hrdnk_private.pilot_mail_recipients` через SQL Editor **только** проекта `qmugcyhfjwmlrvyxvkrj`. Допускаются только ящики, специально выделенные для теста. Перед применением замените защищённые примеры в запросе.

```sql
insert into hrdnk_private.pilot_mail_recipients (email)
values ('qa-one@pilot.example.invalid'), ('qa-two@pilot.example.invalid')
on conflict (email) do nothing;
```

5. Повторно развёртывает `main` в Vercel, затем включает Hook. В Supabase оставляет **Confirm email** и **Secure email change** включёнными и проверяет, что Site URL указывает на `https://hrdnk.ru`. Код доступа пилота остаётся обязательным для форм.

## Приёмка доставки

1. Открыть `/pilot`, зарегистрировать вымышленный аккаунт на первом разрешённом адресе. В приватном ящике найти письмо от `no-reply@mail.hrdnk.ru`, ввести присланный код и войти.
2. Запросить сброс пароля. Получить письмо во входящих, ввести код и задать новый пароль. Проверить отказ со старым паролем и вход с новым.
3. В кабинете запросить смену почты на второй тестовый адрес. Проверить получение двух писем. После первого кода в настройках остаётся старый адрес. После второго отображается новый. Выйти и проверить вход с новым адресом.
4. Во всех письмах проверить отправителя, оформление и успешную доставку по обоим ящикам. При доступности полных заголовков сверить DKIM/SPF. В отчёт записать время и статус доставки без кодов из писем.
5. После приёмки удалить временные аккаунты и при необходимости убрать адреса из обоих списков. Для повторной приёмки использовать новые вымышленные пароли. При отключении почтового контура сначала остановить выдачу тестовых адресов, затем выключить Hook, убрать адреса и ключ из окружения и повторно развернуть проект.

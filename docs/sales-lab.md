# HR ДНК: отдельный синтетический отдел продаж

Модуль для production-проекта HRDNK из summercrm, не hrdnk-supercompany. Собственный путь /sales-lab; штатные страницы, пользователи, авторизация и бизнес-таблицы HRDNK не меняются. Записи в отдельной закрытой схеме hrdnk_sales_lab. Никаких реальных HR, контактов, CRM ключей, писем/оплаты.

Три вымышленных сотрудника: стабильная работа, рост после обучения, переменная нагрузка. В обоих потоках генерируются raw events: lead.created, email.sent, call.completed (PBX talk/hold/wrap), deal.won, qa.scored, survey.invited/responded. Смена 09:00–18:00 МСК. Битрикс24 и amoCRM имеют разные account/event IDs; два потока нельзя суммировать. Нативные формы — явно маркированные подмножества ответов, а не работа с настоящей CRM. ОКК и SCI независимы от нативной оценки звонка.

Приватный API:
- GET /api/sales-lab/{bitrix24|amocrm}/events : from ISO + after ID, лимит 250, next — парный курсор. Bearer machine key only.
- POST /api/sales-lab/produce : producer-only secret. Scheduled raw event creation and persistent watermark. Страница не нужна для запуска.
- GET /sales-lab : Basic demo / separate view key, source selector, журнал.
- Provider-shaped subsets: crm.lead.list, crm.deal.list, voximplant.statistic.get, leads, notes, lead-events.

Включение: проверенная миграция закрытой схемы, отдельные secrets read/write/view/API/cron, исходно disabled. URL и publishable key используются из уже привязанного проекта HRDNK; рабочий Supabase Кармабанка кодом явно исключён. База хранит только SHA-256 ключей. Для расписания Supabase Cron/pg_net, POST защищённого producer URL по UTC, не Vercel Hobby для five-minute polling. Проверять async HTTP и новые события, а не только факт запуска. Самописные правила/seed; LLM и реальные аккаунты amo/Bitrix не задействованы.

Проверка локально: node --test tests/sales-lab.test.mjs. Тест использует реальный HTTP и отдельную встроенную PostgreSQL, проверяет повтор, перезапуск, обе смены, обе CRM и страницу. Это не доказательство hosted scheduler. Локально шкала времени ускорена.

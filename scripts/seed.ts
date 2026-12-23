// Заполняет базу вымышленными данными. Запуск: pnpm db:seed
// Пароли берутся из .env.local (SEED_ADMIN_PASSWORD, SEED_EMPLOYEE_PASSWORD).
import { rm } from "node:fs/promises";
import path from "node:path";
import { hashPassword } from "better-auth/crypto";
import { db, schema } from "../src/db";
import { generateRandomPlan, rng } from "../src/features/office/geometry";
import { dueDateToUtc, utcToDueDate } from "../src/features/requests/rules";
import {
  calcLateness,
  isWorkingDay,
  localDateKey,
  localTimeOn,
  type WorkdaySettings,
} from "../src/lib/time";

const adminPassword = process.env.SEED_ADMIN_PASSWORD;
const employeePassword = process.env.SEED_EMPLOYEE_PASSWORD;
if (!adminPassword || !employeePassword) {
  console.error(
    "Нет SEED_ADMIN_PASSWORD или SEED_EMPLOYEE_PASSWORD в .env.local",
  );
  process.exit(1);
}

const s = schema;

async function main() {
  // Очищаем таблицы (порядок важен из-за внешних ключей)
  for (const t of [
    s.auditLog,
    s.employeePosition,
    s.locationPoint,
    s.attendanceEvent,
    s.workday,
    s.request,
    s.client,
    s.employee,
    s.desk,
    s.officeZone,
    s.officePlan,
    s.department,
    s.holiday,
    s.officeSettings,
    s.session,
    s.account,
    s.verification,
    s.user,
  ]) {
    await db.delete(t);
  }

  await db.insert(s.officeSettings).values({
    id: 1,
    officeName: "Офис веб-студии «Пиксель»",
    // Вымышленная точка в центре Ташкента
    lat: 41.3111,
    lng: 69.2797,
  });

  const deps = {
    design: crypto.randomUUID(),
    front: crypto.randomUUID(),
    back: crypto.randomUUID(),
    pm: crypto.randomUUID(),
  };
  await db.insert(s.department).values([
    { id: deps.design, nameRu: "Дизайн", nameUz: "Dizayn" },
    { id: deps.front, nameRu: "Фронтенд", nameUz: "Frontend" },
    { id: deps.back, nameRu: "Бэкенд", nameUz: "Backend" },
    { id: deps.pm, nameRu: "Менеджмент", nameUz: "Menejment" },
  ]);

  // Загруженные картинки плана больше не нужны
  await rm(path.join(process.cwd(), "data", "uploads"), {
    recursive: true,
    force: true,
  });

  // План офиса без картинки: нарисован случайно (seed фиксирован — план всегда один и тот же)
  const plan = generateRandomPlan(2026);
  await db.insert(s.officePlan).values({ id: 1 });
  await db
    .insert(s.officeZone)
    .values(
      plan.zones.map((z) => ({ type: z.type, x: z.x, y: z.y, w: z.w, h: z.h })),
    );
  const desks = plan.desks.map((d) => ({
    id: crypto.randomUUID(),
    zone: "OPENSPACE",
    ...d,
  }));
  await db.insert(s.desk).values(desks);
  const deskId = (code: string) => desks.find((d) => d.code === code)?.id;

  const holidays = [
    ["01-01", "Новый год", "Yangi yil"],
    ["01-14", "День защитников Родины", "Vatan himoyachilari kuni"],
    ["03-08", "Международный женский день", "Xalqaro xotin-qizlar kuni"],
    ["03-21", "Навруз", "Navro‘z"],
    ["05-09", "День памяти и почестей", "Xotira va qadrlash kuni"],
    ["09-01", "День независимости", "Mustaqillik kuni"],
    ["10-01", "День учителя", "O‘qituvchi va murabbiylar kuni"],
    ["12-08", "День Конституции", "Konstitutsiya kuni"],
  ];
  await db.insert(s.holiday).values(
    [2026, 2027].flatMap((y) =>
      holidays.map(([md, ru, uz]) => ({
        date: `${y}-${md}`,
        nameRu: ru,
        nameUz: uz,
      })),
    ),
  );

  // Админ (без карточки сотрудника — он не отмечает приход)
  const adminHash = await hashPassword(adminPassword as string);
  const adminId = crypto.randomUUID();
  await db.insert(s.user).values({
    id: adminId,
    name: "Алишер Хасанов",
    email: "admin@example.com",
    username: "admin",
    displayUsername: "admin",
    role: "ADMIN",
  });
  await db.insert(s.account).values({
    id: crypto.randomUUID(),
    accountId: adminId,
    providerId: "credential",
    userId: adminId,
    password: adminHash,
  });

  // 5 вымышленных сотрудников
  const people = [
    {
      login: "madina",
      name: "Мадина Азизова",
      position: "UI/UX-дизайнер",
      dep: deps.design,
      desk: "01",
    },
    {
      login: "timur",
      name: "Тимур Рашидов",
      position: "Фронтенд-разработчик",
      dep: deps.front,
      desk: "03",
    },
    {
      login: "nilufar",
      name: "Нилуфар Каримова",
      position: "Бэкенд-разработчик",
      dep: deps.back,
      desk: "05",
    },
    {
      login: "bekzod",
      name: "Бекзод Юсупов",
      position: "Менеджер проектов",
      dep: deps.pm,
      desk: "08",
    },
    {
      login: "sevara",
      name: "Севара Ахмедова",
      position: "Тестировщик",
      dep: deps.front,
      desk: "10",
    },
  ];
  const empId: Record<string, string> = {};
  for (const p of people) {
    const userId = crypto.randomUUID();
    empId[p.login] = crypto.randomUUID();
    await db.insert(s.user).values({
      id: userId,
      name: p.name,
      email: `${p.login}@example.com`,
      username: p.login,
      displayUsername: p.login,
      role: "EMPLOYEE",
    });
    await db.insert(s.account).values({
      id: crypto.randomUUID(),
      accountId: userId,
      providerId: "credential",
      userId,
      // Отдельный хеш (своя соль) для каждого сотрудника
      password: await hashPassword(employeePassword as string),
    });
    await db.insert(s.employee).values({
      id: empId[p.login],
      userId,
      fullName: p.name,
      position: p.position,
      departmentId: p.dep,
      deskId: deskId(p.desk),
      avatarSeed: p.login,
      phone: "+998 90 000-00-00",
    });
  }

  // Отметки за прошлые 10 рабочих дней — для отчётов и сводки (сегодня пусто: отмечаются сами)
  const wd = await getWorkdaySettingsForSeed();
  const rand = rng(2026);
  const dayKeys: string[] = [];
  for (let back = 1; dayKeys.length < 10 && back < 30; back++) {
    const key = localDateKey(
      new Date(Date.now() - back * 86_400_000),
      wd.timezone,
    );
    if (isWorkingDay(key, wd)) dayKeys.push(key);
  }
  let attendanceDays = 0;
  for (const key of dayKeys) {
    for (const p of people) {
      const employeeId = empId[p.login];
      // Приход 08:40…09:25 — часть дней с опозданием
      const arrive = new Date(
        localTimeOn(key, "08:40", wd.timezone).getTime() +
          Math.floor(rand() * 45 * 60) * 1000,
      );
      const lunchOut = new Date(
        localTimeOn(key, "13:00", wd.timezone).getTime() +
          Math.floor(rand() * 15) * 60_000,
      );
      const lunchIn = new Date(
        lunchOut.getTime() + (40 + Math.floor(rand() * 25)) * 60_000,
      );
      const leave = new Date(
        localTimeOn(key, "18:00", wd.timezone).getTime() +
          Math.floor(rand() * 50) * 60_000,
      );
      const late = calcLateness(arrive, wd);
      const workdayId = crypto.randomUUID();
      await db.insert(s.workday).values({
        id: workdayId,
        employeeId,
        date: key,
        firstInAt: arrive,
        endedAt: leave,
        state: "CLOSED",
        closedBy: "USER",
        isLate: late.isLate,
        lateMinutes: late.lateMinutes,
      });
      await db.insert(s.attendanceEvent).values([
        { employeeId, workdayId, type: "IN", at: arrive, source: "WEB" },
        {
          employeeId,
          workdayId,
          type: "OUT",
          reason: "LUNCH",
          at: lunchOut,
          source: "WEB",
        },
        { employeeId, workdayId, type: "IN", at: lunchIn, source: "WEB" },
        {
          employeeId,
          workdayId,
          type: "OUT",
          reason: "END_OF_DAY",
          at: leave,
          source: "WEB",
        },
      ]);
      attendanceDays++;
    }
  }
  // Контрольный пример для проверки отчёта: Мадина, 02.11.2026 (понедельник):
  // приход 9:12, обед 13:00–14:00, уход 18:00 → опоздание 12 мин, в офисе 7:48, вне офиса 1:00
  const EXAMPLE_DATE = "2026-11-02";
  if (!dayKeys.includes(EXAMPLE_DATE)) {
    const t = (hm: string) => new Date(`${EXAMPLE_DATE}T${hm}:00+05:00`);
    const employeeId = empId.madina;
    const late = calcLateness(t("09:12"), wd);
    const workdayId = crypto.randomUUID();
    await db.insert(s.workday).values({
      id: workdayId,
      employeeId,
      date: EXAMPLE_DATE,
      firstInAt: t("09:12"),
      endedAt: t("18:00"),
      state: "CLOSED",
      closedBy: "USER",
      isLate: late.isLate,
      lateMinutes: late.lateMinutes,
    });
    await db.insert(s.attendanceEvent).values([
      { employeeId, workdayId, type: "IN", at: t("09:12"), source: "WEB" },
      {
        employeeId,
        workdayId,
        type: "OUT",
        reason: "LUNCH",
        at: t("13:00"),
        source: "WEB",
      },
      { employeeId, workdayId, type: "IN", at: t("14:00"), source: "WEB" },
      {
        employeeId,
        workdayId,
        type: "OUT",
        reason: "END_OF_DAY",
        at: t("18:00"),
        source: "WEB",
      },
    ]);
  }
  console.log(
    `Отметки: ${attendanceDays} рабочих дней за ${dayKeys.length} дат.`,
  );

  // 5 вымышленных клиентов в разных районах Ташкента
  const clients = [
    {
      name: "ООО «Чиланзар Текстиль»",
      phone: "+998 71 200-00-01",
      address: "Ташкент, Чиланзарский р-н, ул. Бунёдкор, 15",
      lat: 41.2857,
      lng: 69.2043,
      note: "Интернет-магазин тканей",
    },
    {
      name: "Кафе «Самса Хаус»",
      phone: "+998 90 300-00-02",
      address: "Ташкент, Юнусабадский р-н, ул. Амира Темура, 108",
      lat: 41.3402,
      lng: 69.2871,
      note: "Сеть из двух кафе",
    },
    {
      name: "Стоматология «Дентал Плюс»",
      phone: "+998 93 400-00-03",
      address: "Ташкент, Мирабадский р-н, ул. Шахрисабз, 7",
      lat: 41.3047,
      lng: 69.2759,
      note: null,
    },
    {
      name: "Автосалон «Мотор Сити»",
      phone: "+998 97 500-00-04",
      address: "Ташкент, Сергелийский р-н, ул. Янги Сергели, 22",
      lat: 41.2262,
      lng: 69.2199,
      note: "Нужна витрина автомобилей",
    },
    {
      name: "Учебный центр «Speak Up»",
      phone: "+998 99 600-00-05",
      address: "Ташкент, Мирзо-Улугбекский р-н, ул. Буюк Ипак Йули, 41",
      lat: 41.3259,
      lng: 69.3348,
      note: "Курсы английского",
    },
  ].map((c) => ({ id: crypto.randomUUID(), kind: "COMPANY" as const, ...c }));
  await db.insert(s.client).values(clients);

  // Срок через N дней от сегодня (по Ташкенту)
  const due = (days: number) =>
    dueDateToUtc(utcToDueDate(new Date(Date.now() + days * 86_400_000)));

  const requests = [
    {
      c: 0,
      title: "Новый каталог тканей на сайте",
      description:
        "Добавить раздел каталога с фильтрами по типу ткани и цвету, загрузить 120 позиций.",
      status: "NEW" as const,
      who: null,
      days: 10,
    },
    {
      c: 1,
      title: "Меню с онлайн-заказом",
      description:
        "Сделать страницу меню с корзиной и заказом навынос. Съездить в кафе, сфотографировать блюда.",
      status: "ASSIGNED" as const,
      who: "madina",
      days: 5,
    },
    {
      c: 2,
      title: "Запись к врачу через сайт",
      description:
        "Форма записи на приём с выбором врача и времени. Интеграция с их таблицей расписания.",
      status: "IN_PROGRESS" as const,
      who: "timur",
      days: 3,
    },
    {
      c: 3,
      title: "Витрина автомобилей",
      description:
        "Карточки машин с фото, ценой и кнопкой «Записаться на тест-драйв».",
      status: "ASSIGNED" as const,
      who: "bekzod",
      days: -2,
    },
    {
      c: 4,
      title: "Перенос сайта на новый хостинг",
      description: "Перенести сайт и почту, настроить HTTPS и резервные копии.",
      status: "DONE" as const,
      who: "nilufar",
      days: -6,
    },
  ];
  await db.insert(s.request).values(
    requests.map((r, i) => {
      const c = clients[r.c];
      return {
        number: `Z-${String(i + 1).padStart(4, "0")}`,
        clientId: c.id,
        title: r.title,
        description: r.description,
        status: r.status,
        assigneeId: r.who ? empId[r.who] : null,
        address: c.address,
        lat: c.lat,
        lng: c.lng,
        dueAt: due(r.days),
        closedAt:
          r.status === "DONE" ? new Date(Date.now() - 7 * 86_400_000) : null,
      };
    }),
  );
  console.log(`Клиентов: ${clients.length}, заявок: ${requests.length}.`);

  console.log(
    `Готово: 1 админ (admin), ${people.length} сотрудников (${people.map((p) => p.login).join(", ")}), ${desks.length} мест.`,
  );
  console.log(
    "Пароли — в .env.local (SEED_ADMIN_PASSWORD, SEED_EMPLOYEE_PASSWORD).",
  );
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

/** Настройки рабочего дня прямо из только что заполненной базы. */
async function getWorkdaySettingsForSeed(): Promise<WorkdaySettings> {
  const [st] = await db.select().from(s.officeSettings);
  const hs = await db.select({ date: s.holiday.date }).from(s.holiday);
  return {
    workdayStart: st.workdayStart,
    lateGraceMinutes: st.lateGraceMinutes,
    workDays: st.workDays,
    timezone: st.timezone,
    holidays: hs.map((h) => h.date),
  };
}

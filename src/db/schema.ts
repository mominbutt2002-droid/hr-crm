// Схема базы данных. Описание полей — в SPEC.md, раздел 1.
import { sql } from "drizzle-orm";
import {
  index,
  integer,
  real,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";

const id = () =>
  text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID());

const createdAt = () =>
  integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .default(sql`(unixepoch() * 1000)`);

const updatedAt = () =>
  integer("updated_at", { mode: "timestamp_ms" })
    .notNull()
    .default(sql`(unixepoch() * 1000)`)
    .$onUpdate(() => new Date());

export const ROLES = ["ADMIN", "EMPLOYEE"] as const;
export type Role = (typeof ROLES)[number];

export const STATUSES = ["OFF", "OUT", "IN"] as const;
export type Status = (typeof STATUSES)[number];

export const REQUEST_STATUSES = [
  "NEW",
  "ASSIGNED",
  "IN_PROGRESS",
  "DONE",
] as const;
export type RequestStatus = (typeof REQUEST_STATUSES)[number];

export const POSITION_SOURCES = ["SIMULATOR", "PHONE", "SENSOR"] as const;
export type PositionSource = (typeof POSITION_SOURCES)[number];
export const POSITION_KINDS = ["INDOOR", "OUTDOOR"] as const;
export type PositionKind = (typeof POSITION_KINDS)[number];
export const OUT_REASONS = ["LUNCH", "TASK", "PERSONAL", "END_OF_DAY"] as const;
export type OutReason = (typeof OUT_REASONS)[number];

// ─── Better Auth ─────────────────────────────────────────────

export const user = sqliteTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: integer("email_verified", { mode: "boolean" })
    .notNull()
    .default(false),
  image: text("image"),
  username: text("username").unique(),
  displayUsername: text("display_username"),
  role: text("role", { enum: ROLES }).notNull().default("EMPLOYEE"),
  locale: text("locale", { enum: ["ru", "uz"] })
    .notNull()
    .default("ru"),
  theme: text("theme", { enum: ["light", "dark", "system"] })
    .notNull()
    .default("system"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const session = sqliteTable("session", {
  id: text("id").primaryKey(),
  expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
  token: text("token").notNull().unique(),
  ipAddress: text("ip_address"),
  userAgent: text("user_agent"),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const account = sqliteTable("account", {
  id: text("id").primaryKey(),
  accountId: text("account_id").notNull(),
  providerId: text("provider_id").notNull(),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  accessToken: text("access_token"),
  refreshToken: text("refresh_token"),
  idToken: text("id_token"),
  accessTokenExpiresAt: integer("access_token_expires_at", {
    mode: "timestamp_ms",
  }),
  refreshTokenExpiresAt: integer("refresh_token_expires_at", {
    mode: "timestamp_ms",
  }),
  scope: text("scope"),
  // Хеш пароля (scrypt). Открытым текстом пароль не хранится нигде.
  password: text("password"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const verification = sqliteTable("verification", {
  id: text("id").primaryKey(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

// ─── Офис ────────────────────────────────────────────────────

export const department = sqliteTable("department", {
  id: id(),
  nameRu: text("name_ru").notNull(),
  nameUz: text("name_uz").notNull(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

// Рабочее место. x, y — центр места в долях от ширины и высоты плана (0…1),
// поэтому места не съезжают при любом размере картинки.
export const desk = sqliteTable("desk", {
  id: id(),
  code: text("code").notNull().unique(), // номер места: «01»
  pcNumber: text("pc_number"), // номер компьютера: «ПК-01»
  zone: text("zone").notNull().default(""), // название зоны, где стоит место
  x: real("x").notNull().default(0.5),
  y: real("y").notNull().default(0.5),
  // Не используются (остались от первой версии схемы)
  w: real("w").notNull().default(60),
  h: real("h").notNull().default(40),
  rotation: real("rotation").notNull().default(0),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const ZONE_TYPES = [
  "OPENSPACE",
  "RECEPTION",
  "KITCHEN",
  "MEETING",
  "WC",
  "LOUNGE",
  "MANAGER",
  "SERVER",
  "PHONE_BOOTH",
  "STORAGE",
  "WARDROBE",
] as const;
export type ZoneType = (typeof ZONE_TYPES)[number];

// Зона на плане: прямоугольник в долях от размера плана (0…1)
export const officeZone = sqliteTable("office_zone", {
  id: id(),
  type: text("type", { enum: ZONE_TYPES }).notNull(),
  label: text("label"), // своё название, если нужно (иначе — по типу)
  x: real("x").notNull(),
  y: real("y").notNull(),
  w: real("w").notNull(),
  h: real("h").notNull(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

// Подложка плана. Одна запись. Без картинки рисуется сгенерированный план.
export const officePlan = sqliteTable("office_plan", {
  id: integer("id").primaryKey().default(1),
  imageFile: text("image_file"), // имя файла в data/uploads
  imageWidth: integer("image_width"),
  imageHeight: integer("image_height"),
  updatedAt: updatedAt(),
});

export const employee = sqliteTable("employee", {
  id: id(),
  userId: text("user_id")
    .notNull()
    .unique()
    .references(() => user.id, { onDelete: "cascade" }),
  fullName: text("full_name").notNull(),
  position: text("position").notNull(),
  departmentId: text("department_id").references(() => department.id, {
    onDelete: "set null",
  }),
  phone: text("phone"),
  avatarSeed: text("avatar_seed"),
  // Одно место — один сотрудник
  deskId: text("desk_id")
    .unique()
    .references(() => desk.id, { onDelete: "set null" }),
  status: text("status", { enum: STATUSES }).notNull().default("OFF"),
  statusSince: integer("status_since", { mode: "timestamp_ms" }),
  outReason: text("out_reason", { enum: OUT_REASONS }),
  isActive: integer("is_active", { mode: "boolean" }).notNull().default(true),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const officeSettings = sqliteTable("office_settings", {
  id: integer("id").primaryKey().default(1),
  officeName: text("office_name").notNull(),
  lat: real("lat").notNull(),
  lng: real("lng").notNull(),
  checkInRadiusM: integer("check_in_radius_m").notNull().default(150),
  workdayStart: text("workday_start").notNull().default("09:00"),
  lateGraceMinutes: integer("late_grace_minutes").notNull().default(5),
  workDays: text("work_days", { mode: "json" })
    .$type<number[]>()
    .notNull()
    .default(sql`'[1,2,3,4,5]'`),
  timezone: text("timezone").notNull().default("Asia/Tashkent"),
  locationIntervalSec: integer("location_interval_sec").notNull().default(60),
  locationRetentionDays: integer("location_retention_days")
    .notNull()
    .default(90),
  autoCloseTime: text("auto_close_time").notNull().default("23:59"),
  /** Единственный сотрудник, за которым ведётся слежение по геопозиции телефона с момента прихода. */
  trackedEmployeeId: text("tracked_employee_id").references(() => employee.id, {
    onDelete: "set null",
  }),
  updatedAt: updatedAt(),
});

export const holiday = sqliteTable("holiday", {
  id: id(),
  date: text("date").notNull().unique(), // YYYY-MM-DD, местная дата
  nameRu: text("name_ru").notNull(),
  nameUz: text("name_uz").notNull(),
  createdAt: createdAt(),
});

// ─── CRM ─────────────────────────────────────────────────────

export const client = sqliteTable("client", {
  id: id(),
  name: text("name").notNull(),
  kind: text("kind", { enum: ["COMPANY", "PERSON"] })
    .notNull()
    .default("COMPANY"),
  contactName: text("contact_name"),
  phone: text("phone"),
  email: text("email"),
  address: text("address"),
  lat: real("lat"),
  lng: real("lng"),
  note: text("note"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const request = sqliteTable(
  "request",
  {
    id: id(),
    number: text("number").notNull().unique(),
    clientId: text("client_id")
      .notNull()
      .references(() => client.id, { onDelete: "restrict" }),
    title: text("title").notNull(),
    description: text("description"),
    status: text("status", { enum: REQUEST_STATUSES }).notNull().default("NEW"),
    priority: text("priority", { enum: ["LOW", "NORMAL", "HIGH"] })
      .notNull()
      .default("NORMAL"),
    assigneeId: text("assignee_id").references(() => employee.id, {
      onDelete: "set null",
    }),
    address: text("address"),
    lat: real("lat"),
    lng: real("lng"),
    dueAt: integer("due_at", { mode: "timestamp_ms" }),
    closedAt: integer("closed_at", { mode: "timestamp_ms" }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("request_assignee_idx").on(t.assigneeId)],
);

// ─── Учёт времени ────────────────────────────────────────────

export const workday = sqliteTable(
  "workday",
  {
    id: id(),
    employeeId: text("employee_id")
      .notNull()
      .references(() => employee.id, { onDelete: "cascade" }),
    date: text("date").notNull(), // YYYY-MM-DD, местная дата
    firstInAt: integer("first_in_at", { mode: "timestamp_ms" }).notNull(),
    endedAt: integer("ended_at", { mode: "timestamp_ms" }),
    state: text("state", { enum: ["OPEN", "CLOSED"] })
      .notNull()
      .default("OPEN"),
    isLate: integer("is_late", { mode: "boolean" }).notNull().default(false),
    lateMinutes: integer("late_minutes").notNull().default(0),
    closedBy: text("closed_by", { enum: ["USER", "AUTO", "ADMIN"] }),
    flags: text("flags", { mode: "json" })
      .$type<string[]>()
      .notNull()
      .default(sql`'[]'`),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("workday_employee_date_uq").on(t.employeeId, t.date)],
);

export const attendanceEvent = sqliteTable(
  "attendance_event",
  {
    id: id(),
    employeeId: text("employee_id")
      .notNull()
      .references(() => employee.id, { onDelete: "cascade" }),
    workdayId: text("workday_id")
      .notNull()
      .references(() => workday.id, { onDelete: "cascade" }),
    type: text("type", { enum: ["IN", "OUT"] }).notNull(),
    reason: text("reason", { enum: OUT_REASONS }),
    requestId: text("request_id").references(() => request.id, {
      onDelete: "set null",
    }),
    at: integer("at", { mode: "timestamp_ms" }).notNull(),
    lat: real("lat"),
    lng: real("lng"),
    accuracyM: real("accuracy_m"),
    source: text("source", { enum: ["WEB", "ADMIN", "AUTO"] })
      .notNull()
      .default("WEB"),
    note: text("note"),
    createdAt: createdAt(),
  },
  (t) => [index("event_employee_at_idx").on(t.employeeId, t.at)],
);

export const locationPoint = sqliteTable(
  "location_point",
  {
    id: id(),
    employeeId: text("employee_id")
      .notNull()
      .references(() => employee.id, { onDelete: "cascade" }),
    workdayId: text("workday_id")
      .notNull()
      .references(() => workday.id, { onDelete: "cascade" }),
    at: integer("at", { mode: "timestamp_ms" }).notNull(),
    lat: real("lat").notNull(),
    lng: real("lng").notNull(),
    accuracyM: real("accuracy_m"),
    source: text("source", { enum: POSITION_SOURCES })
      .notNull()
      .default("PHONE"),
  },
  (t) => [index("location_employee_at_idx").on(t.employeeId, t.at)],
);

/**
 * Текущее положение сотрудника — одна строка на человека.
 * INDOOR — точка на плане офиса (доли 0…1), OUTDOOR — координаты в городе.
 * Пишется только через /api/positions (имитация, телефон, датчики).
 */
export const employeePosition = sqliteTable("employee_position", {
  employeeId: text("employee_id")
    .primaryKey()
    .references(() => employee.id, { onDelete: "cascade" }),
  workdayId: text("workday_id")
    .notNull()
    .references(() => workday.id, { onDelete: "cascade" }),
  kind: text("kind", { enum: POSITION_KINDS }).notNull(),
  x: real("x"),
  y: real("y"),
  zoneId: text("zone_id").references(() => officeZone.id, {
    onDelete: "set null",
  }),
  lat: real("lat"),
  lng: real("lng"),
  accuracyM: real("accuracy_m"),
  source: text("source", { enum: POSITION_SOURCES }).notNull(),
  at: integer("at", { mode: "timestamp_ms" }).notNull(),
});

export const auditLog = sqliteTable(
  "audit_log",
  {
    id: id(),
    actorType: text("actor_type", {
      enum: ["USER", "AGENT", "SYSTEM"],
    }).notNull(),
    actorId: text("actor_id"),
    action: text("action").notNull(),
    entity: text("entity").notNull(),
    entityId: text("entity_id"),
    before: text("before", { mode: "json" }),
    after: text("after", { mode: "json" }),
    at: integer("at", { mode: "timestamp_ms" })
      .notNull()
      .default(sql`(unixepoch() * 1000)`),
  },
  (t) => [index("audit_at_idx").on(t.at)],
);

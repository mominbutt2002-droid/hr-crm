import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import {
  MAX_IMAGE_BYTES,
  MIME_BY_EXT,
  planImagePath,
  sniffImage,
  UPLOAD_DIR,
} from "@/features/office/storage";
import { getCurrentUser } from "@/lib/session";

const { officePlan, auditLog } = schema;

/** Картинка плана — только для вошедших пользователей. */
export async function GET() {
  if (!(await getCurrentUser())) return new Response(null, { status: 401 });
  const [plan] = await db.select().from(officePlan).where(eq(officePlan.id, 1));
  if (!plan?.imageFile) return new Response(null, { status: 404 });
  try {
    const data = await readFile(planImagePath(plan.imageFile));
    const ext = path.extname(plan.imageFile).slice(1);
    return new Response(data, {
      headers: {
        "Content-Type": MIME_BY_EXT[ext] ?? "application/octet-stream",
        "Cache-Control": "private, max-age=31536000, immutable",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return new Response(null, { status: 404 });
  }
}

/** Загрузка новой картинки плана (только админ). Поля: file, width, height. */
export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (user?.role !== "ADMIN")
    return Response.json({ error: "forbidden" }, { status: 403 });

  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  const width = Number(form?.get("width"));
  const height = Number(form?.get("height"));
  if (!(file instanceof File))
    return Response.json({ error: "imageRequired" }, { status: 400 });
  if (file.size > MAX_IMAGE_BYTES)
    return Response.json({ error: "imageTooBig" }, { status: 400 });
  if (
    !Number.isInteger(width) ||
    !Number.isInteger(height) ||
    width < 50 ||
    height < 50 ||
    width > 20000 ||
    height > 20000
  )
    return Response.json({ error: "imageType" }, { status: 400 });

  const buf = new Uint8Array(await file.arrayBuffer());
  const kind = sniffImage(buf);
  if (!kind) return Response.json({ error: "imageType" }, { status: 400 });

  await mkdir(UPLOAD_DIR, { recursive: true });
  const name = `office-plan-${Date.now()}.${kind.ext}`;
  await writeFile(planImagePath(name), buf);

  const [old] = await db.select().from(officePlan).where(eq(officePlan.id, 1));
  await db
    .insert(officePlan)
    .values({ id: 1, imageFile: name, imageWidth: width, imageHeight: height })
    .onConflictDoUpdate({
      target: officePlan.id,
      set: {
        imageFile: name,
        imageWidth: width,
        imageHeight: height,
        updatedAt: new Date(),
      },
    });
  if (old?.imageFile)
    await unlink(planImagePath(old.imageFile)).catch(() => {});
  await db.insert(auditLog).values({
    actorType: "USER",
    actorId: user.id,
    action: "plan.image.upload",
    entity: "office_plan",
    entityId: "1",
    after: { file: name, width, height },
  });
  return Response.json({ ok: true });
}

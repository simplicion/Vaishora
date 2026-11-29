import { getDb } from "@/server/db";
import { seedDatabase } from "@/server/seed";
import { ok, fail, handleError } from "@/server/http";
import { revalidateTag } from "next/cache";

export async function POST(req: Request) {
  if (process.env.NODE_ENV === "production") {
    return fail("Not allowed in production", 403);
  }
  try {
    const db = await getDb();
    await seedDatabase(db);
    revalidateTag("catalog", "max");
    revalidateTag("artists", "max");
    return ok({ message: "Seeded master data and categories successfully" });
  } catch (e) {
    console.error("[dev/seed error]", e);
    return fail((e as Error).message ?? "Error", 500);
  }
}

import { listLocalities } from "@/server/catalog";
import { ok, handleError } from "@/server/http";

export async function GET() {
  try {
    const list = await listLocalities();
    return ok({ localities: list });
  } catch (e) {
    return handleError(e);
  }
}

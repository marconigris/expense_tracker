import { readFile } from "node:fs/promises";
import path from "node:path";
import { requireUser } from "@/lib/auth";

/** Marco's birthday gift for Moni. Kept out of /public so only signed-in users can see it. */
export async function GET() {
  await requireUser();
  const image = await readFile(path.join(process.cwd(), "private", "regalo.jpg"));
  return new Response(new Uint8Array(image), { headers: { "Content-Type": "image/jpeg", "Cache-Control": "private, max-age=86400" } });
}

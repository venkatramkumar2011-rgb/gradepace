import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

/** Keeps one picture from page.tsx where make.py looks for it. */
export async function POST(req: Request) {
  const name = new URL(req.url).searchParams.get("name") ?? "";
  if (!/^(icon|mask|tab|back|bloom|mark|word)-(day|night)$/.test(name) || process.env.NODE_ENV === "production") {
    return new Response("No", { status: 400 });
  }
  const dir = path.join(process.cwd(), "node_modules/.cache/logo-art");
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, `${name}.png`), Buffer.from(await req.arrayBuffer()));
  return new Response("Saved");
}

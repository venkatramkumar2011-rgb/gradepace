import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

/** Writes one picture from page.tsx into the widget's asset catalog. */
export async function POST(req: Request) {
  const name = new URL(req.url).searchParams.get("name") ?? "";
  const m = /^(Sky|Lit|Flowers[1-6])-(light|dark)\.(jpg|png)$/.exec(name);
  if (!m || process.env.NODE_ENV === "production") return new Response("No", { status: 400 });
  const dir = path.join(process.cwd(), "ios/App/GradePaceWidget/Assets.xcassets", `${m[1]}.imageset`);
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, name), Buffer.from(await req.arrayBuffer()));
  return new Response("Saved");
}

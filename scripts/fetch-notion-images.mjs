// Notionのサムネイル画像をビルド時にダウンロードして public/notion/ に保存する。
// 署名付きURLの失効対策。npm run build の最初に実行される。
import { Client } from "@notionhq/client";
import fs from "node:fs";
import path from "node:path";

// ローカル実行用に .env を読む（CIでは env から渡るので不要）
try {
  const env = fs.readFileSync(path.join(process.cwd(), ".env"), "utf8");
  for (const line of env.split("\n")) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
} catch {}

const token = process.env.NOTION_TOKEN;
const databaseId = process.env.NOTION_DATABASE_ID;
if (!token || !databaseId) {
  console.warn("NOTION_TOKEN / NOTION_DATABASE_ID が無いため画像取得をスキップします");
  process.exit(0);
}

const notion = new Client({ auth: token });
const outDir = path.join(process.cwd(), "public", "notion");
fs.mkdirSync(outDir, { recursive: true });

try {
  const res = await notion.databases.query({
    database_id: databaseId,
    filter: { property: "公開状態", select: { equals: "公開" } },
  });

  for (const page of res.results) {
    const file = page.properties["サムネイル"]?.files?.[0];
    const url = file?.file?.url ?? file?.external?.url;
    if (!url) continue;
    try {
      const r = await fetch(url);
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const buf = Buffer.from(await r.arrayBuffer());
      fs.writeFileSync(path.join(outDir, `${page.id}.jpg`), buf);
      console.log(`saved: ${page.id}.jpg`);
    } catch (e) {
      console.warn(`skip ${page.id}: ${e.message}`);
    }
  }
} catch (e) {
  console.warn(`画像取得に失敗（ビルドは継続）: ${e.message}`);
}

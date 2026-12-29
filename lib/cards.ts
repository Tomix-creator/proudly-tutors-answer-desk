import fs from "node:fs";
import path from "node:path";

export const ALLOWED_ROLES = ["parent_student", "tutor", "admin"] as const;
export type RoleName = (typeof ALLOWED_ROLES)[number];

export interface KnowledgeCard {
  slug: string;
  filePath: string;
  title: string;
  updatedAt: string;
  owner: string;
  category: string;
  reviewIntervalDays: number;
  visibility: RoleName[];
  body: string;
}

export function parseCardMarkdown(raw: string, filePath: string): KnowledgeCard {
  const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/);
  if (!match) {
    throw new Error(`Card missing YAML frontmatter: ${filePath}`);
  }

  const frontmatterText = match[1];
  const body = match[2].trim();
  const meta: Record<string, string> = {};

  for (const line of frontmatterText.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const colonIdx = trimmed.indexOf(":");
    if (colonIdx === -1) continue;
    const key = trimmed.slice(0, colonIdx).trim();
    const value = trimmed.slice(colonIdx + 1).trim();
    meta[key] = value;
  }

  const slug = path.basename(filePath, ".md");
  const title = (meta.title || "").replace(/^["']|["']$/g, "").trim();
  const updatedAt = (meta.updated_at || "").replace(/^["']|["']$/g, "").trim();
  const owner = (meta.owner || "").replace(/^["']|["']$/g, "").trim();
  const category = (meta.category || "").replace(/^["']|["']$/g, "").trim();
  const reviewIntervalDays = Number(meta.review_interval_days);

  if (!title) throw new Error(`Card ${slug} is missing 'title'`);
  if (!updatedAt || Number.isNaN(Date.parse(updatedAt))) {
    throw new Error(`Card ${slug} has invalid 'updated_at': ${updatedAt}`);
  }
  if (!owner) throw new Error(`Card ${slug} is missing 'owner'`);
  if (!category) throw new Error(`Card ${slug} is missing 'category'`);
  if (!Number.isInteger(reviewIntervalDays) || reviewIntervalDays <= 0) {
    throw new Error(`Card ${slug} has invalid 'review_interval_days'`);
  }

  // Brief 1 Step 3.3: fail ingestion if visibility is missing, empty, or invalid
  const rawVis = (meta.visibility || "").trim();
  let parsedVis: unknown;
  try {
    parsedVis = JSON.parse(rawVis);
  } catch {
    throw new Error(`Card ${slug} has invalid JSON array for 'visibility': ${rawVis}`);
  }

  if (!Array.isArray(parsedVis) || parsedVis.length === 0) {
    throw new Error(`INGESTION GUARD: Card ${slug} has empty or missing 'visibility'.`);
  }

  const visibility: RoleName[] = [];
  for (const r of parsedVis) {
    if (typeof r !== "string" || !(ALLOWED_ROLES as readonly string[]).includes(r)) {
      throw new Error(`Card ${slug} contains unknown role '${String(r)}' in 'visibility'.`);
    }
    if (!visibility.includes(r as RoleName)) {
      visibility.push(r as RoleName);
    }
  }

  if (!body) throw new Error(`Card ${slug} has an empty body.`);

  return {
    slug,
    filePath,
    title,
    updatedAt,
    owner,
    category,
    reviewIntervalDays,
    visibility,
    body,
  };
}

export function loadAllCards(cardsDir = path.join(process.cwd(), "cards")): KnowledgeCard[] {
  if (!fs.existsSync(cardsDir)) {
    throw new Error(`Cards directory not found: ${cardsDir}`);
  }
  const files = fs
    .readdirSync(cardsDir)
    .filter((f) => f.endsWith(".md"))
    .sort();

  return files.map((file) => {
    const fullPath = path.join(cardsDir, file);
    const raw = fs.readFileSync(fullPath, "utf8");
    return parseCardMarkdown(raw, fullPath);
  });
}

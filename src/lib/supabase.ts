import { createClient, type SupabaseClient } from "@supabase/supabase-js";

// Defaults point at the production Voice-Maker Supabase project so the live
// site works even where hosting env vars cannot be set (the Netlify site
// lives in another team). The publishable key is public-safe by design:
// row-level security policies protect all data, and this key grants no
// access beyond what RLS allows. Env vars still override both values.
const DEFAULT_SUPABASE_URL = "https://shvheusxtrappwdftjpx.supabase.co";
const DEFAULT_SUPABASE_PUBLISHABLE_KEY =
  "sb_publishable_ppKpsYncfICRTm-NJSoEXg_OR4VWSoH";

const url =
  (import.meta.env?.VITE_SUPABASE_URL as string | undefined) ||
  DEFAULT_SUPABASE_URL;
const anonKey =
  (import.meta.env?.VITE_SUPABASE_ANON_KEY as string | undefined) ||
  DEFAULT_SUPABASE_PUBLISHABLE_KEY;

export const isSupabaseConfigured = Boolean(url && anonKey);

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(url!, anonKey!)
  : null;

export interface Profile {
  id: string;
  display_name: string;
  avatar_url: string | null;
  review_prompt_stage: number;
  created_at: string;
}

export interface Generation {
  id: string;
  user_id: string;
  client_id: string;
  title: string;
  script_excerpt: string;
  voice: string;
  expression: string | null;
  audio_path: string;
  is_public: boolean;
  play_count: number;
  like_count: number;
  created_at: string;
  profiles?: { display_name: string; avatar_url: string | null } | null;
  audioUrl?: string;
  likedByMe?: boolean;
}

export interface Review {
  id: string;
  user_id: string;
  rating: number;
  body: string;
  created_at: string;
  profiles?: { display_name: string; avatar_url: string | null } | null;
}

export const GUEST_GENERATION_LIMIT = 3;
const GUEST_COUNT_KEY = "voice-maker-guest-generations";

export function getGuestGenerationCount(): number {
  try {
    return Math.max(0, Number(localStorage.getItem(GUEST_COUNT_KEY)) || 0);
  } catch {
    return 0;
  }
}

export function incrementGuestGenerationCount(): number {
  const next = getGuestGenerationCount() + 1;
  try {
    localStorage.setItem(GUEST_COUNT_KEY, String(next));
  } catch {
    // Best effort: the limit is a soft, browser-based gate.
  }
  return next;
}

/**
 * Review prompt policy (Kausar's rule): ask after the FIRST voice creation;
 * if dismissed, ask again after 20 creations; if dismissed again, never.
 * Once a review is submitted, never ask again.
 * stage 0 = never asked, 1 = asked at 1 and dismissed, 2 = done asking.
 */
export function shouldShowReviewPrompt(
  generationCount: number,
  hasReview: boolean,
  stage: number,
): boolean {
  if (hasReview || stage >= 2) return false;
  if (stage === 0) return generationCount >= 1;
  return generationCount >= 20;
}

export function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "V";
  return (parts[0][0] + (parts[1]?.[0] ?? "")).toUpperCase();
}

async function attachSignedUrls(rows: Generation[]): Promise<Generation[]> {
  if (!supabase || rows.length === 0) return rows;
  const { data } = await supabase.storage
    .from("voices")
    .createSignedUrls(
      rows.map((row) => row.audio_path),
      60 * 60,
    );
  const byPath = new Map(
    (data ?? []).map((entry) => [entry.path, entry.signedUrl]),
  );
  return rows.map((row) => ({ ...row, audioUrl: byPath.get(row.audio_path) ?? undefined }));
}

/**
 * Keep only each creator's single best voice (input must already be ranked
 * best-first), so the home showcase represents many users, never one user
 * filling every slot. Pure function — unit-tested.
 */
export function dedupeBestPerUser<T extends { user_id: string }>(
  rows: T[],
  limit: number,
): T[] {
  const seen = new Set<string>();
  const result: T[] = [];
  for (const row of rows) {
    if (seen.has(row.user_id)) continue;
    seen.add(row.user_id);
    result.push(row);
    if (result.length >= limit) break;
  }
  return result;
}

export async function fetchPopularGenerations(
  currentUserId?: string,
): Promise<Generation[]> {
  if (!supabase) return [];
  // Fetch a deep ranked pool, then keep max ONE voice per creator, top 15.
  const { data, error } = await supabase
    .from("generations")
    .select("*, profiles!generations_user_id_fkey(display_name, avatar_url)")
    .eq("is_public", true)
    .order("play_count", { ascending: false })
    .order("like_count", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(60);
  if (error) throw error;
  let rows = dedupeBestPerUser((data ?? []) as Generation[], 15);
  rows = await attachSignedUrls(rows);
  if (currentUserId && rows.length > 0) {
    const { data: likes } = await supabase
      .from("likes")
      .select("generation_id")
      .eq("user_id", currentUserId)
      .in(
        "generation_id",
        rows.map((row) => row.id),
      );
    const liked = new Set((likes ?? []).map((like) => like.generation_id));
    rows = rows.map((row) => ({ ...row, likedByMe: liked.has(row.id) }));
  }
  return rows;
}

export type PublicVoicesSort = "popular" | "newest";

export interface PublicVoicesPage {
  rows: Generation[];
  total: number;
  hasMore: boolean;
}

/**
 * One server-side page of public voices for the /voices gallery.
 * Signed audio URLs are created only for the rows on this page, so the
 * home page and gallery stay fast no matter how many voices exist.
 */
export async function fetchPublicVoicesPage(options: {
  page?: number;
  pageSize?: number;
  search?: string;
  sort?: PublicVoicesSort;
  currentUserId?: string;
}): Promise<PublicVoicesPage> {
  const page = Math.max(0, options.page ?? 0);
  const pageSize = Math.min(50, Math.max(1, options.pageSize ?? 20));
  if (!supabase) return { rows: [], total: 0, hasMore: false };

  const term = (options.search ?? "")
    .trim()
    .replace(/[%_,()\\"]/g, " ")
    .replace(/\s+/g, " ")
    .slice(0, 80);

  let query = supabase
    .from("generations")
    .select("*, profiles!generations_user_id_fkey(display_name, avatar_url)", {
      count: "exact",
    })
    .eq("is_public", true);

  if (term) {
    // Creator-name matches need profile ids first; title/script/voice
    // matches are filtered directly on generations.
    const { data: creators } = await supabase
      .from("profiles")
      .select("id")
      .ilike("display_name", `%${term}%`)
      .limit(50);
    const filters = [
      `title.ilike.%${term}%`,
      `script_excerpt.ilike.%${term}%`,
      `voice.ilike.%${term}%`,
    ];
    const creatorIds = (creators ?? []).map((creator) => creator.id);
    if (creatorIds.length > 0) {
      filters.push(`user_id.in.(${creatorIds.join(",")})`);
    }
    query = query.or(filters.join(","));
  }

  if (options.sort === "newest") {
    query = query.order("created_at", { ascending: false });
  } else {
    query = query
      .order("play_count", { ascending: false })
      .order("like_count", { ascending: false })
      .order("created_at", { ascending: false });
  }

  const from = page * pageSize;
  const { data, error, count } = await query.range(from, from + pageSize - 1);
  if (error) throw error;

  let rows = await attachSignedUrls((data ?? []) as Generation[]);
  if (options.currentUserId && rows.length > 0) {
    const { data: likes } = await supabase
      .from("likes")
      .select("generation_id")
      .eq("user_id", options.currentUserId)
      .in(
        "generation_id",
        rows.map((row) => row.id),
      );
    const liked = new Set((likes ?? []).map((like) => like.generation_id));
    rows = rows.map((row) => ({ ...row, likedByMe: liked.has(row.id) }));
  }

  const total = count ?? rows.length;
  return { rows, total, hasMore: from + rows.length < total };
}

export async function fetchReviews(limit = 6): Promise<Review[]> {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from("reviews")
    .select("*, profiles!reviews_user_id_fkey(display_name, avatar_url)")
    .order("created_at", { ascending: false })
    .limit(Math.min(50, Math.max(1, limit)));
  if (error) throw error;
  return (data ?? []) as Review[];
}

export async function fetchMyGenerations(
  userId: string,
): Promise<Generation[]> {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from("generations")
    .select("*, profiles!generations_user_id_fkey(display_name, avatar_url)")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) throw error;
  return attachSignedUrls((data ?? []) as Generation[]);
}

export async function saveGenerationToCloud(input: {
  userId: string;
  clientId: string;
  title: string;
  script: string;
  voice: string;
  expression?: string;
  base64: string;
  mimeType: string;
}): Promise<void> {
  if (!supabase) return;
  // generations.user_id references profiles(id): make sure the profile row
  // exists even if the signup trigger was missed (e.g. Google sign-in).
  const { error: profileError } = await supabase
    .from("profiles")
    .upsert({ id: input.userId }, { onConflict: "id", ignoreDuplicates: true });
  if (profileError) throw profileError;
  const binary = atob(input.base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  const blob = new Blob([bytes], { type: input.mimeType || "audio/wav" });
  const safeClientId = input.clientId.replace(/[^a-zA-Z0-9_-]/g, "");
  const audioPath = `${input.userId}/${safeClientId}.wav`;
  // Large WAV uploads can fail mid-multipart ("Unexpected end of
  // multipart data"); retry a couple of times before giving up.
  let uploadError: unknown = null;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const { error } = await supabase.storage
      .from("voices")
      .upload(audioPath, blob, {
        contentType: input.mimeType || "audio/wav",
        upsert: true,
      });
    if (!error) {
      uploadError = null;
      break;
    }
    uploadError = error;
    await new Promise((resolve) => setTimeout(resolve, 1000 * (attempt + 1)));
  }
  if (uploadError) throw uploadError;
  const { error } = await supabase.from("generations").upsert(
    {
      user_id: input.userId,
      client_id: input.clientId,
      title: input.title.slice(0, 120),
      script_excerpt: input.script.slice(0, 500),
      voice: input.voice,
      expression: input.expression ?? null,
      audio_path: audioPath,
      is_public: true,
    },
    { onConflict: "user_id,client_id", ignoreDuplicates: true },
  );
  if (error) throw error;
}

export async function setGenerationPublic(
  id: string,
  isPublic: boolean,
): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase
    .from("generations")
    .update({ is_public: isPublic })
    .eq("id", id);
  if (error) throw error;
}

export async function deleteGeneration(row: Generation): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase
    .from("generations")
    .delete()
    .eq("id", row.id);
  if (error) throw error;
  await supabase.storage.from("voices").remove([row.audio_path]);
}

export async function incrementPlayCount(id: string): Promise<void> {
  if (!supabase) return;
  await supabase.rpc("increment_play_count", { generation_id: id });
}

export async function toggleLike(
  userId: string,
  generationId: string,
  currentlyLiked: boolean,
): Promise<void> {
  if (!supabase) return;
  if (currentlyLiked) {
    const { error } = await supabase
      .from("likes")
      .delete()
      .eq("user_id", userId)
      .eq("generation_id", generationId);
    if (error) throw error;
  } else {
    const { error } = await supabase
      .from("likes")
      .insert({ user_id: userId, generation_id: generationId });
    if (error) throw error;
  }
}

export async function getReviewState(userId: string): Promise<{
  generationCount: number;
  hasReview: boolean;
  stage: number;
}> {
  if (!supabase) return { generationCount: 0, hasReview: false, stage: 2 };
  const [countResult, reviewResult, profileResult] = await Promise.all([
    supabase
      .from("generations")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId),
    supabase.from("reviews").select("id").eq("user_id", userId).maybeSingle(),
    supabase
      .from("profiles")
      .select("review_prompt_stage")
      .eq("id", userId)
      .maybeSingle(),
  ]);
  return {
    generationCount: countResult.count ?? 0,
    hasReview: Boolean(reviewResult.data),
    stage: profileResult.data?.review_prompt_stage ?? 0,
  };
}

export async function submitReview(
  userId: string,
  rating: number,
  body: string,
): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.from("reviews").upsert(
    { user_id: userId, rating, body: body.trim().slice(0, 1000) },
    { onConflict: "user_id" },
  );
  if (error) throw error;
  await supabase
    .from("profiles")
    .update({ review_prompt_stage: 2 })
    .eq("id", userId);
}

export async function setReviewPromptStage(
  userId: string,
  stage: number,
): Promise<void> {
  if (!supabase) return;
  await supabase
    .from("profiles")
    .update({ review_prompt_stage: stage })
    .eq("id", userId);
}

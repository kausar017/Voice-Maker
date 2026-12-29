import React, { useEffect, useRef, useState } from "react";
import {
  Clapperboard,
  Download,
  ImagePlus,
  Loader2,
  LogIn,
  Play,
  Trash2,
  X,
} from "lucide-react";

/**
 * Video Studio: character reference images + scene script -> AI video clip
 * (Gemini Omni via /api/video), with an Extend chain that continues each
 * clip from where the previous one ended. Script/settings/clip metadata
 * persist in localStorage; clip video data persists in IndexedDB so the
 * scene list survives reloads. Video generation needs a paid Gemini API
 * plan; on the free tier the server error is shown as a clear toast and
 * the script/images stay intact.
 */

interface ReferenceImage {
  id: string;
  name: string;
  mimeType: string;
  data: string; // base64, no data: prefix
}

interface VideoClip {
  id: string;
  prompt: string;
  interactionId: string;
  durationSeconds: number;
  aspectRatio: string;
  resolution: string;
  createdAt: number;
  extendedFromId?: string;
}

interface VideoStudioProps {
  isSignedIn: boolean;
  onSignIn: () => void;
  showToast: (
    kind: "success" | "error" | "info",
    message: string,
    durationMs?: number,
  ) => void;
}

const SETTINGS_KEY = "voicemaker-video-studio";
const MAX_IMAGES = 6;
const MAX_IMAGE_BYTES = 3 * 1024 * 1024;
const COST_PER_SECOND: Record<string, number> = {
  "360p": 0.023,
  "720p": 0.07,
  "1080p": 0.104,
};
const PAID_TIER_TOAST =
  "Video generation needs a paid Gemini API plan — it's not available on the free tier. Add a paid API key to use Video Studio.";

// --- IndexedDB for clip video data (too large for localStorage) ---
function openVideoDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("voicemaker-video", 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore("clips");
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function idbSet(key: string, value: string): Promise<void> {
  const db = await openVideoDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("clips", "readwrite");
    tx.objectStore("clips").put(value, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function idbGet(key: string): Promise<string | null> {
  const db = await openVideoDb();
  return new Promise((resolve, reject) => {
    const request = db.transaction("clips").objectStore("clips").get(key);
    request.onsuccess = () => resolve((request.result as string) || null);
    request.onerror = () => reject(request.error);
  });
}

async function idbDelete(key: string): Promise<void> {
  const db = await openVideoDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("clips", "readwrite");
    tx.objectStore("clips").delete(key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

interface SavedState {
  script: string;
  aspectRatio: string;
  resolution: string;
  durationSeconds: number;
  clips: VideoClip[];
}

function loadSaved(): SavedState {
  const fallback: SavedState = {
    script: "",
    aspectRatio: "16:9",
    resolution: "720p",
    durationSeconds: 10,
    clips: [],
  };
  try {
    const raw = window.localStorage.getItem(SETTINGS_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return {
      script: typeof parsed.script === "string" ? parsed.script : "",
      aspectRatio: parsed.aspectRatio === "9:16" ? "9:16" : "16:9",
      resolution: COST_PER_SECOND[parsed.resolution] ? parsed.resolution : "720p",
      durationSeconds: Math.min(15, Math.max(3, Number(parsed.durationSeconds) || 10)),
      clips: Array.isArray(parsed.clips) ? parsed.clips : [],
    };
  } catch {
    return fallback;
  }
}

export const VideoStudio: React.FC<VideoStudioProps> = ({
  isSignedIn,
  onSignIn,
  showToast,
}) => {
  const [saved] = useState(loadSaved);
  const [script, setScript] = useState(saved.script);
  const [aspectRatio, setAspectRatio] = useState(saved.aspectRatio);
  const [resolution, setResolution] = useState(saved.resolution);
  const [durationSeconds, setDurationSeconds] = useState(saved.durationSeconds);
  const [clips, setClips] = useState<VideoClip[]>(saved.clips);
  const [images, setImages] = useState<ReferenceImage[]>([]);
  const [generating, setGenerating] = useState<string | null>(null); // 'new' or clip id being extended
  const [videoUrls, setVideoUrls] = useState<Record<string, string>>({});
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Persist script/settings/clip metadata; script only clears manually.
  useEffect(() => {
    try {
      window.localStorage.setItem(
        SETTINGS_KEY,
        JSON.stringify({ script, aspectRatio, resolution, durationSeconds, clips }),
      );
    } catch {
      // Best-effort persistence.
    }
  }, [script, aspectRatio, resolution, durationSeconds, clips]);

  // Restore clip video data from IndexedDB.
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const urls: Record<string, string> = {};
      for (const clip of saved.clips) {
        try {
          const data = await idbGet(clip.id);
          if (data) urls[clip.id] = data;
        } catch {
          // Clip metadata stays; video can be regenerated/extended.
        }
      }
      if (!cancelled && Object.keys(urls).length > 0) setVideoUrls(urls);
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const estimatedCost = (COST_PER_SECOND[resolution] * durationSeconds).toFixed(2);

  const handleFiles = async (files: FileList | null) => {
    if (!files) return;
    const room = MAX_IMAGES - images.length;
    if (room <= 0) {
      showToast("error", `You can use at most ${MAX_IMAGES} reference images.`);
      return;
    }
    const next: ReferenceImage[] = [];
    for (const file of Array.from(files).slice(0, room)) {
      if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
        showToast("error", `"${file.name}" is not a PNG, JPEG or WebP image.`);
        continue;
      }
      if (file.size > MAX_IMAGE_BYTES) {
        showToast("error", `"${file.name}" is larger than 3 MB. Use a smaller image.`);
        continue;
      }
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(file);
      });
      next.push({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        name: file.name,
        mimeType: file.type,
        data: dataUrl.split(",")[1] || "",
      });
    }
    if (next.length > 0) setImages((current) => [...current, ...next]);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const generate = async (extendFrom?: VideoClip) => {
    if (!isSignedIn) {
      showToast(
        "error",
        "Sign in to use Video Studio — video generation is for signed-in creators.",
        10000,
      );
      onSignIn();
      return;
    }
    if (!script.trim()) {
      showToast("error", "Write the scene script first — describe the scene and the dialogue.");
      return;
    }
    if (generating) return;
    setGenerating(extendFrom ? extendFrom.id : "new");
    try {
      const response = await fetch("/api/video", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          script: script.trim(),
          images: images.map((image) => ({ data: image.data, mimeType: image.mimeType })),
          aspectRatio,
          resolution,
          durationSeconds: extendFrom ? Math.min(10, durationSeconds) : durationSeconds,
          previousInteractionId: extendFrom?.interactionId || undefined,
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        if (data.code === "paid_tier_required") {
          showToast("error", PAID_TIER_TOAST, 12000);
        } else if (data.code === "quota_exceeded") {
          showToast("error", "Gemini quota limit reached for video generation. Please wait a little and try again.", 10000);
        } else if (data.code === "invalid_api_key") {
          showToast("error", "The Gemini API key is invalid or not configured. Check the server API key and try again.", 10000);
        } else {
          showToast("error", data.error || "Video generation failed. Please try again.", 10000);
        }
        return;
      }
      const clip: VideoClip = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        prompt: script.trim(),
        interactionId: data.interactionId || "",
        durationSeconds: extendFrom ? Math.min(10, durationSeconds) : durationSeconds,
        aspectRatio,
        resolution,
        createdAt: Date.now(),
        extendedFromId: extendFrom?.id,
      };
      const dataUrl = `data:${data.mimeType || "video/mp4"};base64,${data.videoBase64}`;
      setClips((current) => [...current, clip]);
      setVideoUrls((current) => ({ ...current, [clip.id]: dataUrl }));
      void idbSet(clip.id, dataUrl).catch(() => undefined);
      showToast(
        "success",
        extendFrom
          ? "Extended clip added to your scene list."
          : "Video clip created and added to your scene list.",
      );
    } catch {
      showToast("error", "Could not reach the video server. Check your connection and try again.", 10000);
    } finally {
      setGenerating(null);
    }
  };

  const removeClip = (clip: VideoClip) => {
    if (!window.confirm("Remove this clip from the scene list?")) return;
    setClips((current) => current.filter((item) => item.id !== clip.id));
    setVideoUrls((current) => {
      const next = { ...current };
      delete next[clip.id];
      return next;
    });
    void idbDelete(clip.id).catch(() => undefined);
  };

  const selectClass =
    "rounded-lg border border-zinc-700 bg-panel px-3 py-2 text-sm text-zinc-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent";

  return (
    <div className="mx-auto w-full max-w-5xl">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
            <Clapperboard className="h-6 w-6 text-accent-text" /> Video Studio
          </h1>
          <p className="mt-1 max-w-2xl text-sm leading-relaxed text-zinc-400">
            Upload your character images, write the scene script with dialogue,
            and generate a video clip. Extend a clip to continue the story
            from exactly where it ended.
          </p>
        </div>
        <span className="rounded-full border border-zinc-700 px-3 py-1 text-[11px] text-zinc-400">
          Needs a paid Gemini API plan
        </span>
      </header>

      {!isSignedIn && (
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-zinc-800 bg-surface px-4 py-3">
          <p className="text-sm text-zinc-300">
            Video generation is for signed-in creators.{" "}
            <span className="text-zinc-500">
              Sign in free, then generate with a paid Gemini API plan.
            </span>
          </p>
          <button
            type="button"
            onClick={onSignIn}
            className="flex items-center gap-2 rounded-lg bg-white px-4 py-2 text-xs font-semibold text-zinc-950 transition-colors hover:bg-zinc-200"
          >
            <LogIn className="h-3.5 w-3.5" /> Sign in
          </button>
        </div>
      )}

      <div className="mt-6 grid gap-5 lg:grid-cols-[1fr_320px]">
        {/* Script + references */}
        <section className="rounded-2xl border border-zinc-800 bg-surface p-5">
          <label htmlFor="video-script" className="text-sm font-semibold">
            Scene script
          </label>
          <p className="mt-1 text-xs leading-relaxed text-zinc-500">
            Describe the scene, who is in it, and the exact dialogue. The
            speaker will be seen speaking the lines as written.
          </p>
          <textarea
            id="video-script"
            value={script}
            onChange={(event) => setScript(event.target.value)}
            rows={7}
            maxLength={4000}
            placeholder={
              "Example: The family stands before the old village house at dusk. Arif says: \"Wow! This looks like a haunted house!\" Grandfather smiles and replies: \"Not haunted, this is my father's house.\""
            }
            className="mt-3 w-full rounded-xl border border-zinc-800 bg-panel p-4 text-sm leading-relaxed text-zinc-100 placeholder:text-zinc-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          />
          <div className="mt-2 flex items-center justify-between text-xs text-zinc-500">
            <span>{script.length} / 4000 characters</span>
            <button
              type="button"
              onClick={() => setScript("")}
              className="rounded-md border border-zinc-700 px-2.5 py-1 font-medium text-zinc-300 transition-colors hover:border-zinc-500"
            >
              Clear
            </button>
          </div>

          <h2 className="mt-6 text-sm font-semibold">
            Character reference images{" "}
            <span className="font-normal text-zinc-500">
              ({images.length}/{MAX_IMAGES})
            </span>
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-zinc-500">
            Faces and outfits stay identical to these images. PNG, JPEG or
            WebP, up to 3 MB each.
          </p>
          <div className="mt-3 flex flex-wrap gap-3">
            {images.map((image) => (
              <figure
                key={image.id}
                className="relative h-24 w-24 overflow-hidden rounded-xl border border-zinc-800"
              >
                <img
                  src={`data:${image.mimeType};base64,${image.data}`}
                  alt={image.name}
                  className="h-full w-full object-cover"
                />
                <button
                  type="button"
                  aria-label={`Remove ${image.name}`}
                  onClick={() =>
                    setImages((current) => current.filter((item) => item.id !== image.id))
                  }
                  className="absolute right-1 top-1 rounded-full bg-black/70 p-1 text-white transition-colors hover:bg-black"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </figure>
            ))}
            {images.length < MAX_IMAGES && (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex h-24 w-24 flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-zinc-700 text-xs font-medium text-zinc-400 transition-colors hover:border-zinc-500 hover:text-zinc-200"
              >
                <ImagePlus className="h-5 w-5" /> Add image
              </button>
            )}
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            multiple
            className="hidden"
            onChange={(event) => void handleFiles(event.target.files)}
          />
        </section>

        {/* Settings */}
        <aside className="h-fit rounded-2xl border border-zinc-800 bg-surface p-5">
          <h2 className="text-sm font-semibold">Clip settings</h2>
          <div className="mt-4 space-y-4">
            <div>
              <label htmlFor="video-aspect" className="text-xs font-medium text-zinc-400">
                Aspect ratio
              </label>
              <select
                id="video-aspect"
                value={aspectRatio}
                onChange={(event) => setAspectRatio(event.target.value)}
                className={`${selectClass} mt-1.5 w-full`}
              >
                <option value="16:9">16:9 — landscape (YouTube)</option>
                <option value="9:16">9:16 — vertical (Shorts/Reels)</option>
              </select>
            </div>
            <div>
              <label htmlFor="video-resolution" className="text-xs font-medium text-zinc-400">
                Resolution
              </label>
              <select
                id="video-resolution"
                value={resolution}
                onChange={(event) => setResolution(event.target.value)}
                className={`${selectClass} mt-1.5 w-full`}
              >
                <option value="360p">360p — draft</option>
                <option value="720p">720p — recommended</option>
                <option value="1080p">1080p — upscaled</option>
              </select>
            </div>
            <div>
              <label htmlFor="video-duration" className="text-xs font-medium text-zinc-400">
                Duration: {durationSeconds}s
              </label>
              <input
                id="video-duration"
                type="range"
                min={3}
                max={15}
                step={1}
                value={durationSeconds}
                onChange={(event) => setDurationSeconds(Number(event.target.value))}
                className="mt-2 w-full accent-accent"
              />
              <p className="mt-1 text-[11px] text-zinc-500">
                New clips up to 15s. Extensions add up to 10s each.
              </p>
            </div>
            <p className="rounded-xl border border-zinc-800 bg-panel px-3 py-2.5 text-xs leading-relaxed text-zinc-400">
              Estimated API cost:{" "}
              <strong className="text-zinc-100">${estimatedCost}</strong> for
              this clip ({resolution}, {durationSeconds}s). Charged to the
              paid Gemini API plan.
            </p>
            <button
              type="button"
              disabled={generating !== null}
              onClick={() => void generate()}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-white py-3 text-sm font-semibold text-zinc-950 transition-colors hover:bg-zinc-200 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {generating === "new" ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" /> Generating video…
                </>
              ) : (
                <>
                  <Play className="h-4 w-4" /> Generate video
                </>
              )}
            </button>
            <p className="text-[11px] leading-relaxed text-zinc-500">
              Your script and images stay here even if generation fails, so
              you can fix and retry without retyping.
            </p>
          </div>
        </aside>
      </div>

      {/* Scene list */}
      <section className="mt-8">
        <h2 className="text-lg font-semibold tracking-tight">
          Scene list{" "}
          <span className="text-sm font-normal text-zinc-500">
            {clips.length} clip{clips.length === 1 ? "" : "s"} ·{" "}
            {clips.reduce((sum, clip) => sum + clip.durationSeconds, 0)}s total
          </span>
        </h2>
        {clips.length === 0 ? (
          <div className="mt-4 rounded-2xl border border-dashed border-zinc-700 p-8 text-center">
            <Clapperboard className="mx-auto h-7 w-7 text-zinc-500" />
            <p className="mt-3 text-sm font-medium text-zinc-200">
              No video clips yet.
            </p>
            <p className="mx-auto mt-1 max-w-md text-sm text-zinc-500">
              Generate your first scene above. Then use Extend on a clip to
              continue the story from exactly where it ended.
            </p>
          </div>
        ) : (
          <ol className="mt-4 space-y-4">
            {clips.map((clip, index) => (
              <li
                key={clip.id}
                className="rounded-2xl border border-zinc-800 bg-surface p-4"
              >
                <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500">
                  <span className="font-semibold text-zinc-200">
                    Scene {index + 1}
                  </span>
                  <span>
                    {clip.durationSeconds}s · {clip.aspectRatio} · {clip.resolution}
                  </span>
                  {clip.extendedFromId && (
                    <span className="rounded-full border border-zinc-700 px-2 py-0.5">
                      Extension
                    </span>
                  )}
                  <span className="ml-auto">
                    {new Date(clip.createdAt).toLocaleString()}
                  </span>
                </div>
                {videoUrls[clip.id] ? (
                  <video
                    src={videoUrls[clip.id]}
                    controls
                    playsInline
                    className={`mt-3 w-full rounded-xl border border-zinc-800 bg-black ${
                      clip.aspectRatio === "9:16" ? "mx-auto max-w-xs" : ""
                    }`}
                  />
                ) : (
                  <p className="mt-3 rounded-xl border border-zinc-800 bg-panel px-3 py-3 text-xs text-zinc-500">
                    Video data is not stored on this device anymore. You can
                    still extend this clip, or generate the scene again.
                  </p>
                )}
                <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-zinc-300">
                  {clip.prompt}
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={generating !== null || !clip.interactionId}
                    onClick={() => void generate(clip)}
                    className="flex items-center gap-2 rounded-lg bg-accent px-4 py-2 text-xs font-semibold text-fixed-white transition-colors hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {generating === clip.id ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" /> Extending…
                      </>
                    ) : (
                      "Extend this clip"
                    )}
                  </button>
                  {videoUrls[clip.id] && (
                    <a
                      href={videoUrls[clip.id]}
                      download={`voice-maker-scene-${index + 1}.mp4`}
                      className="flex items-center gap-2 rounded-lg border border-zinc-700 px-4 py-2 text-xs font-semibold text-zinc-100 transition-colors hover:border-zinc-500"
                    >
                      <Download className="h-3.5 w-3.5" /> Download
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => removeClip(clip)}
                    className="flex items-center gap-2 rounded-lg border border-zinc-700 px-4 py-2 text-xs font-semibold text-zinc-300 transition-colors hover:border-zinc-500"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Remove
                  </button>
                </div>
                <p className="mt-2 text-[11px] text-zinc-500">
                  Extend uses the script above as the next scene and continues
                  from this clip's ending.
                </p>
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
};

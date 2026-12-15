import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { useConvexMutationQuery } from "../lib/hooks";
import { toast } from "../lib/toast";

const MAX_SECONDS = 180;

/** Record → upload to Convex storage → AssemblyAI transcribes → mapped like a text dump. */
export function VoiceButton({ canvasId }: { canvasId: Id<"canvases"> }) {
  const generateUploadUrl = useConvexMutationQuery(api.dumps.generateUploadUrl);
  const addVoice = useConvexMutationQuery(api.dumps.addVoice);
  const [state, setState] = useState<"idle" | "recording" | "uploading">("idle");
  const [seconds, setSeconds] = useState(0);
  const recorder = useRef<MediaRecorder | null>(null);
  const timer = useRef<number | null>(null);

  useEffect(() => () => stopTimer(), []);
  function stopTimer() {
    if (timer.current !== null) window.clearInterval(timer.current);
    timer.current = null;
  }

  async function start() {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      toast("This browser can't record audio.", "error");
      return;
    }
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      toast("Microphone access was blocked.", "error");
      return;
    }
    const type = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg"].find((t) =>
      MediaRecorder.isTypeSupported(t),
    );
    const rec = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
    const chunks: Blob[] = [];
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    rec.onstop = () => {
      stream.getTracks().forEach((t) => t.stop());
      stopTimer();
      const blob = new Blob(chunks, { type: (rec.mimeType || "audio/webm").split(";")[0] });
      void upload(blob);
    };
    recorder.current = rec;
    rec.start(1000);
    setSeconds(0);
    setState("recording");
    timer.current = window.setInterval(() => {
      setSeconds((s) => {
        if (s + 1 >= MAX_SECONDS) recorder.current?.stop();
        return s + 1;
      });
    }, 1000);
  }

  async function upload(blob: Blob) {
    if (blob.size < 2000) {
      setState("idle");
      toast("That recording was too short.", "error");
      return;
    }
    setState("uploading");
    try {
      const url = await generateUploadUrl.mutateAsync({ canvasId });
      const res = await fetch(url, { method: "POST", headers: { "Content-Type": blob.type }, body: blob });
      if (!res.ok) throw new Error(`Upload failed (${res.status})`);
      const { storageId } = (await res.json()) as { storageId: Id<"_storage"> };
      await addVoice.mutateAsync({ canvasId, storageId });
    } catch (err) {
      if (!(err instanceof Error && err.message.startsWith("Upload failed"))) return; // already toasted
      toast("Couldn't upload the recording.", "error");
    } finally {
      setState("idle");
    }
  }

  const recording = state === "recording";
  return (
    <button
      type="button"
      onClick={() => (recording ? recorder.current?.stop() : void start())}
      disabled={state === "uploading"}
      aria-label={recording ? "Stop recording" : "Record a voice dump"}
      className={`relative inline-flex h-9 items-center gap-2 rounded-xs border px-3 text-sm transition-colors disabled:opacity-50 ${
        recording ? "border-scribble bg-scribble/10 text-chalk" : "border-line text-muted hover:border-muted hover:text-chalk"
      }`}
    >
      <span className="relative grid h-3 w-3 place-items-center">
        <AnimatePresence>
          {recording && (
            <motion.span
              className="absolute inset-0 rounded-full bg-scribble"
              initial={{ scale: 1, opacity: 0.6 }}
              animate={{ scale: 2.4, opacity: 0 }}
              transition={{ duration: 1.2, repeat: Infinity }}
            />
          )}
        </AnimatePresence>
        <span className={`h-2.5 w-2.5 rounded-full ${recording ? "bg-scribble" : "bg-muted"}`} />
      </span>
      {state === "uploading"
        ? "Uploading…"
        : recording
          ? `Stop · ${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`
          : "Talk it out"}
    </button>
  );
}

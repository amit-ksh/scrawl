"""Generate the demo voiceover with ElevenLabs, one MP3 per scene plus a joined track.

Usage:  ELEVENLABS_API_KEY=... python demo/voiceover.py [scene-id ...]
Needs ffmpeg/ffprobe on PATH. Writes demo/voiceover/*.mp3 and timings.json.
"""
import json, os, subprocess, sys, urllib.request, urllib.error
from pathlib import Path

HERE = Path(__file__).resolve().parent
OUT = HERE / "voiceover"
GAP = 0.6  # seconds of silence between scenes in the joined track


def tts(cfg, text, prev_text, next_text):
    url = f"https://api.elevenlabs.io/v1/text-to-speech/{cfg['voice']['id']}?output_format=mp3_44100_128"
    body = {"text": text, "model_id": cfg["model"], "voice_settings": cfg["settings"]}
    if prev_text:
        body["previous_text"] = prev_text
    if next_text:
        body["next_text"] = next_text
    req = urllib.request.Request(url, data=json.dumps(body).encode(), method="POST", headers={
        "xi-api-key": os.environ["ELEVENLABS_API_KEY"],
        "Content-Type": "application/json",
        "Accept": "audio/mpeg",
    })
    try:
        with urllib.request.urlopen(req, timeout=120) as r:
            return r.read()
    except urllib.error.HTTPError as e:
        sys.exit(f"ElevenLabs {e.code}: {e.read().decode(errors='replace')}")


def duration(p):
    return float(subprocess.check_output(["ffprobe", "-v", "error", "-show_entries", "format=duration",
                                          "-of", "csv=p=0", str(p)]).strip())


def main():
    cfg = json.loads((HERE / "script.json").read_text(encoding="utf-8"))
    scenes = cfg["scenes"]
    only = set(sys.argv[1:])
    OUT.mkdir(exist_ok=True)
    for i, s in enumerate(scenes):
        if only and s["id"] not in only:
            continue
        prev = scenes[i - 1]["vo"] if i else None
        nxt = scenes[i + 1]["vo"] if i + 1 < len(scenes) else None
        (OUT / f"{s['id']}.mp3").write_bytes(tts(cfg, s["vo"], prev, nxt))
        print("wrote", s["id"])

    # Joined track with a short gap between scenes, plus a timings sheet for the edit.
    t, timings, parts = 0.0, [], []
    for s in scenes:
        p = OUT / f"{s['id']}.mp3"
        d = duration(p)
        timings.append({"id": s["id"], "start": round(t, 2), "end": round(t + d, 2), "screen": s["screen"]})
        parts.append(p)
        t += d + GAP
    inputs, filt = [], ""
    for n, p in enumerate(parts):
        inputs += ["-i", str(p)]
        filt += f"[{n}:a]apad=pad_dur={GAP}[a{n}];"
    filt += "".join(f"[a{n}]" for n in range(len(parts))) + f"concat=n={len(parts)}:v=0:a=1[out]"
    subprocess.check_call(["ffmpeg", "-y", "-v", "error", *inputs, "-filter_complex", filt, "-map", "[out]",
                           "-c:a", "libmp3lame", "-b:a", "192k", str(OUT / "voiceover-full.mp3")])
    (OUT / "timings.json").write_text(json.dumps(timings, indent=2), encoding="utf-8")
    print(f"joined track: {t - GAP:.1f}s")


if __name__ == "__main__":
    main()

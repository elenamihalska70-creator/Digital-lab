# Digital Lab video optimization

`public/videos/` retains the original MP4 sources. Vite publishes the MP4s from `media/web-videos/` at the existing `/videos/` URLs in the normal build and both Cloudflare modes. Keeping an optimized copy in source control avoids an FFmpeg dependency in Vercel and Cloudflare builds. The Vite build fails if a source lacks a derivative or if a derivative is empty or reaches 25 MiB.

All nine sources and derivatives use H.264 and AAC. The derivatives use compatible yuv420p and faststart, with audio, frame composition and full duration preserved. The 16:9 clips were reduced to 1280×720, the 4:3 clips to 1280×960 and the portrait MicroAssist clip to 720×1280. No crop, blur, or removal of visual attribution was applied.

| File | Current page use | Original bytes | Web bytes | Duration (s) | Marks visible in sampled frames |
| --- | --- | ---: | ---: | ---: | --- |
| `AI_Website_Transformation.mp4` | FR/EN home transformation section | 40766617 | 5868085 | 45.093 | CapCut, lower left around 22.5 and 41 s and on end card |
| `microassist.mp4` | FR/EN project cards and `/projects/microassist` | 37518617 | 3438936 | 236.147 | CapCut, lower left and upper right on different frames |
| `microassist-expert.mp4` | FR/EN project cards and `/projects/microassist-expert` | 13044499 | 8411382 | 71.900 | Created with Pictory, lower right |
| `socle-local.mp4` | FR/EN project cards and `/projects/socle-local` | 9890935 | 1136917 | 10.356 | No editor watermark seen in samples |
| `automatisation.mp4` | FR/EN project cards and `/projects/assistant-reservation-ia` | 16840134 | 2415492 | 50.225 | CapCut, lower left and upper right |
| `digitallab-audit-site-web.mp4` | FR/EN home Audit spotlight/showcase and `/audit-site-web` | 6040612 | 2845951 | 19.033 | MiniMax / Hailuo AI, lower right on final scene |
| `automatisation-communications-web.mp4` | FR/EN home automation showcase and its direct video link | 3982517 | 1830431 | 14.602 | MiniMax mark, lower right on phone scene |
| `Digitallab_audit.mp4` | Shipped legacy asset, no active app reference | 14566247 | 3018161 | 14.953 | MiniMax / Hailuo AI, lower right on final scene |
| `automatisation-communications.mp4` | Shipped legacy asset, no active app reference | 5796445 | 1710884 | 13.467 | MiniMax mark, lower right on phone scene |

The original player attached media near the viewport and loaded metadata. Some cards played on hover, project cases autoplayed, and the transformation video played near the viewport. The optimization switched all playback to explicit interaction. DL-VIDEO-UX-02 restores muted mouse-hover playback only for portfolio cards on fine-pointer hover devices, subject to reduced-motion preferences. Only one portfolio preview plays at a time. Leaving a hovered card pauses and resets the player to its poster. On touch devices and with reduced motion, use the labelled play button or native player controls. The transformation frame and standalone Audit cards now share the portfolio hover and playback controls. Project detail pages still use explicit playback. During a preview, the artwork is hidden once the first frame starts playing. Leaving a hover preview restores the artwork and resets the video.

All seven active clips have posters. The transformation uses its WebP source frame, Audit uses the existing Audit project poster in both placements, the automation showcase uses its existing WebP, and the four project clips use their existing project art. Players use inline playback and `preload="none"`. The browser checks cover no initial or scroll-driven MP4 requests, playback on interaction, and hover reset.

Visual review used original and optimized frames at approximately 9%, 50% and 91% of each clip, plus additional source samples. Editors' marks remain visible. Motion transitions can differ by a frame in the comparison, and small UI text is softer after resizing. Dark intervals in the MicroAssist source, including around 118 and 215 seconds, are present in the source. If that runtime was unintended, request the original timeline and a clean export before shortening the clip.

## Source requests and reuse

For replacement, ask the owner for original CapCut projects or clean exports for the transformation, MicroAssist and reservation clips; the source timeline and licensed stock for Pictory's MicroAssist Expert; and original licensed MiniMax/Hailuo generations or clean exports for the audit and communications clips. Verify the applicable terms and maintain any required credit. Marks change corners and sometimes sit next to subtitles or demo UI. Reframing to remove them risks cutting meaningful content. Use composition-only reframing after rights review if a clean export is unavailable; keep the full frame in the meantime.

Future re-exports can use FFmpeg libx264, CRF 21, fast preset, yuv420p, AAC 80 kb/s, and `-movflags +faststart`. The current derivatives use a 1,600 kb/s video peak cap and a 720 kb/s cap for the long portrait clip, with a matching VBV buffer. Preserve the source aspect ratio and audio. Run the normal and both standby builds, then run `node scripts/check-video-ui.mjs` with Playwright Chromium available.

## Homepage hero exception (DL-HERO-WEBSITE-01)

The FR/EN homepage Glass Cubes hero is the only clip that plays without interaction. It is a decorative, muted loop (`autoplay muted loop playsInline`, no audio track) at `/media/hero/glass-cubes-loop.mp4`. It is 3,194,384 bytes, 1280×720 H.264, faststart, 14.83 s.

The file is already a web derivative. The `public/videos/` + `media/web-videos/` pipeline would need a second identical copy, so the clip is published once from `public/media/hero/`, outside that pipeline.

The poster `/media/hero/glass-cubes-poster.webp` is the first frame of the loop, 89,090 bytes.

Loading rules:
- The poster is the first paint and the only hero media in prerendered HTML.
- The clip is requested no earlier than 1.2 s after the `load` event, during idle time.
- The clip is never requested with `prefers-reduced-motion: reduce`, with Save-Data, or on 2G connections.
- Playback pauses while the hero is off screen.
- A labelled FR/EN pause button is provided.
- An optional sound (the clip's original audio, `/media/hero/glass-cubes-sound.mp3`, 239 KB) is downloaded only after a click on the sound button. It follows the video and is never present without it. See `docs/DL-HERO-05-SOUND.md`.

Checks:
- `scripts/check-video-ui.mjs` tracks hero requests separately. It requires them on `/` and `/en/` and forbids them on every other page. All other clips still require an interaction.
- `scripts/check-hero-ui.mjs` covers prerendered HTML, the post-load delay, reduced motion, Save-Data, the loop, pause and layout.

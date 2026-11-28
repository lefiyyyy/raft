# Trailer capture

Renders the 20 s CrazyGames preview video straight from the game, frame by frame,
so it is smooth even on a machine that can't run the game in real time.

```
npm run build && npx vite preview --port 4173 &
DIRECTOR=director3.page.js node tools/trailer/render.cjs L 1920 1080 out_land high   # landscape frames (JPEG + meta.json)
DIRECTOR=director3.page.js node tools/trailer/render.cjs P 1080 1620 out_port high   # portrait 2:3
python3 tools/trailer/post.py out_land preview_landscape.mp4 # edit: flashes, punches, RGB split, grade
python3 tools/trailer/post.py out_port preview_portrait.mp4
python3 tools/trailer/music.py out_land/meta.json music.m4a  # optional soundtrack for social cuts
ffmpeg -i preview_landscape.mp4 -i music.m4a -c:v copy -c:a copy -shortest trailer_with_sound.mp4
```

- `vclock.js` replaces the page clock (timers, rAF, `performance.now`, CSS animations) with a virtual one,
  so every frame advances exactly 1/30 s.
- `director.page.js` builds the raft and scripts the 13 shots (camera, shark, hook, loot, cosmetics). It uses
  the `?debug` hooks and `G.cineCam`; the shipped game never touches either.
- Shot lengths sit on a 14-frame beat grid (128.57 BPM) so cuts land on the music.
- CrazyGames wants the preview silent, 15–20 s, 1080p 16:9 and 2:3, no black bars or "play now" text, and
  the cover as the opening frame. `post.py` also writes `*_frame0.png`, which is used for the cover images.
- Needs Playwright with Chromium, Python 3 with numpy and Pillow, and ffmpeg.

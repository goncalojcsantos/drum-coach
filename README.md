# Drum Coach

A drum practice web app for iPad and electronic drum kits (built around the Alesis Nitro Mesh). It runs in a browser, has no build step and stores data only on the device. The app text is in Portuguese (Portugal).

**Live:** https://goncalojcsantos.github.io/drum-coach/ · **Wiring diagram:** [wiring.html](https://goncalojcsantos.github.io/drum-coach/wiring.html)

## Running it on the iPad
1. Open the URL above in the free **Web MIDI Browser** app. Safari can't read MIDI.
2. Connect the cables as shown in `wiring.html`: a USB-C hub on the iPad, USB-A→USB-B to the module, 3.5 mm audio from the hub to the module's AUX IN, and headphones in the module. The Magic Keyboard's USB-C port only charges the iPad.
3. In the app, go to **Configurar** and run the pad setup and timing calibration.

## Features
- **Hoje (daily plan):** a routine sized to each player's daily goal: warm-up rudiment, groove, reading, fills/dynamics, a song, and an inner-clock test. It advances automatically as lessons are completed, and gives coaching tips based on recent timing.
- **Lições:** 65 lessons in 7 categories (fundamentals, rudiments, rock/pop grooves, fills, reading, dynamics, song grooves) plus the player's own exercises. The song-groove pack has simplified main grooves from 15 well-known rock/pop songs, each with a button that searches YouTube for a drumless version.
  - Real drum notation (SVG) and a scrolling note highway. A "De memória" view hides the notes.
  - Every note is scored for drum and timing: perfect/early/late/missed/extra. Accents and ghost notes are checked for dynamics.
  - Modes: play in time, or "Esperar por mim" (waits for the right drum). Auto-BPM, 4×/8×/∞ repetitions.
  - Results with stars, a per-note heatmap on the notation, tips, records. "Completed" means 2 stars at 80% of the target tempo or faster; "mastered" means 3 stars at the target tempo.
- **Exercise editor:** step grid (notes, accents, ghost notes, open hi-hat) with live notation preview and playback. Custom exercises are practised with full scoring, for example the teacher's homework or grooves from songs.
- **Músicas (YouTube play-along):** song library, tap-to-sync from the snare (tempo and phase found by regression), verification click, fine nudge, A-B loop, 50–100% speed with optional speed-up on each loop, beat-level timing scoring and saved results. Uses the official embedded player (youtube-nocookie).
- **Drum charts for songs:** import the drum part into any YouTube song: a standard MIDI file (for example from MuseScore: Download → MIDI) or a Clone Hero chart (`notes.mid` in Rock Band format with Pro Drums tom markers, `notes.chart`, or a `.sng` package). Buttons open MuseScore and Songsterr already searched for the video's title. The chart is aligned with the video automatically from a few bars of playing (it also corrects small tempo differences and can be re-synced at any point to fix drift), or roughly with one tap when the drums start, then fine-tuned with ±20 ms and ±1 bar. While the video plays, the app shows scrolling notation pages and a note highway, scores every note (perfect/early/late/missed/extra), can play the chart's drums with synth sounds to check the sync, and saves the result.
- **Practice tools for songs:** sections from the chart (tap "Refrão 1" to loop it), a smart loop that speeds up when you get it right and slows down when you don't, the hardest bars found after each play (loop them slowly or turn them into an exercise), record and play back your last take, a per-song progress line, and **Concerto** mode (whole song, no stops, score and a table between players).
- **Generated practice:** sight-reading with a new pattern every time (5 levels) and a fill trainer (groove plus a free bar or beats to improvise, scored only on timing).
- **Learn a song step by step (🎯 Aprender):** the main groove as an exercise, then each section looped from 75% up to 100%, then the whole song at rising speeds, each step ticked off automatically.
- **Song feedback over time:** the section you keep missing across sessions, and "Música some" mode, where the song goes silent for a few bars to check you keep time on your own.
- **Timing per limb:** whether the bass drum, snare or hi-hat runs early or late compared with the others, after each session and in Progresso.
- **Copy what you hear** (ear training) and **speed tests** (singles, doubles, paradiddles, bass drum) with a record chart.
- **🖐 Treino de mãos (hand trainer):** singles (RLRL) and doubles (RRLL) with one hand on each cymbal, so the app knows which hand hit. Three modes: a ladder that climbs a few BPM after each clean step until two fails, steady endurance at 80–90% of the record, and speed bursts (one bar at double speed every four). Shows timing per hand, wrong-hand strokes, how loud the 2nd note of each double is, and where tension starts. Optional front-camera mirror (no image analysis).
- **Teacher's homework:** notes plus pinned exercises (📌 TPC) that get their own block in the daily plan.
- **Weekly challenge** on the Hoje screen, different every week for each player.
- **Nitro module features:** hi-hat pedal openness gauge (CC4) and open/closed hi-hat checking in songs, cymbal-choke detection, and optional MIDI out: hear the click or the chart's drums through the module's own sounds, and switch the module's kit from the app.
- **Control from the drums:** crash twice to start, crash + ride together to stop, floor tom twice to go back to the start or loop point. Works in songs, lessons and the metronome. The stop gesture is ignored when the music itself asks for those cymbals (chart has crash/ride at that moment, lesson uses crash/ride or has a free fill zone, or the song has no synced chart).
- **Simple screen while playing:** in songs, the options hide while the music plays (video small, feedback, score and lanes only) and come back on pause; can be turned off in Configurar. TV mode shows only the essentials with every piece in a fixed grid slot.
- **Song practice view:** songs open in lanes-only view; while playing the screen uses the same compact layout as TV mode (small video, feedback and play controls in one row, then map, score, notation/lanes). A green/yellow/red strip under the song map shows how each bar went the last time it was played (saved per song and chart level); the running song score is always visible next to the sections. Hits from the previous pass of a loop are cleared (optionally shown faded). Floor tom twice while a charted song plays jumps back to loop point A, unless the chart has a floor tom there.
- **Backing music in lessons:** synthesised band without drums (Rock, Eletrónica, Funk, Balada) locked to the lesson tempo (`music.js`, hooked into the metronome's beat scheduler).
- **Play feedback:** mini drum kit that lights the next pad and flashes each hit's grade (`kit-view.js`, drawn by the highway); ◀/▶ arrows on early/late notes; combo with ×2 (16) / ×4 (32) points multiplier; 3-2-1 countdown in the lanes before a loop or the first note.
- **Count-in, pause and celebration (songs):** every start/restart counts 3-2-1 with a click at the song's tempo (when there is room, the video pre-rolls muted so the count lands on the real beats); pausing opens a popup with the result so far and big buttons (continue, restart, train the weakest part, options); the end of a song or lesson plays an animated score screen (note points → accuracy bonus → combo bonus, stars on a bar, badges) with the details below. Hi-hat 2× while paused trains the weakest part; 🔔 Clique adds a click on every beat of charted songs; optional per-song Nitro kit (Program Change, experimental).
- **Lanes:** colour by limb (right orange, left cyan, feet purple) with a small legend; lane names light up with the next pad; green glow on perfect hits.
- **Results and levels:** end-of-song card with accuracy, points, best combo, per-section bars and "Treinar esta parte"; confetti on records and 3 stars; XP and levels computed from stored progress (`levels.js`), shown in the top bar and Progresso.
- **Explained in the app:** a short visible line under the play controls lists the drum commands, and ❓ buttons open step-by-step guides for the drum commands, every song button, the backing beat and the lesson options (no hover needed on iPad).
- **Backing beat** in the metronome (rock, 16ths, half-time, feet only), optionally leaving every 4th bar free for fills.
- **Dynamics in songs:** accents and ghost notes are checked when the chart has them.
- **Share an exercise as a link** (🔗 Partilhar); opening the link adds it to "Os meus exercícios" (or paste it in Lições → Colar link).
- **⚑ problem reports:** one tap records what was happening (screen, song/lesson, bar, settings, recent errors). Copy them all from Configurar.
- **Gentler start:** a guided tour for each new player, and advanced options hidden for the first two weeks (or until "Mostrar todas as opções").
- **Recorded drum sounds** (a real acoustic kit) for playback on the iPad.
- **Works offline** for lessons, metronome and progress (service worker). Songs need internet.
- **Metrónomo:** subdivisions, accent, count-in, gap click, speed trainer, tap tempo, live timing meter and histogram, scrolling timeline.
- **Kit:** live kit view and velocity/evenness statistics per pad.
- **Progresso:** daily goal ring, streak, 14-day chart, totals, skills per category, session history.
- **Players:** separate progress per player. The kit setup (pad map, calibration, songs, custom exercises) is shared.
- **Backup and sync:** Configurar → "Cópia de segurança" exports all players and settings as JSON (download + clipboard) and restores from pasted text. Optional cloud sync (Firebase, no accounts: a private sync code) keeps a copy online and shares progress between devices; see [docs/SYNC.md](docs/SYNC.md).

## Development
See [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md) for how the app works, the iPad constraints and the content rules. In short: serve the folder over HTTP (for example, `python -m http.server`). The keyboard plays the kit in test mode: Z kick, X snare, C hi-hat, V open hi-hat, A/S/D toms, Q crash, W ride. Add `?debug` to expose `window.__dc`.

| File | Purpose |
|---|---|
| `js/main.js` | App shell, tabs, metronome screen, setup, progress |
| `js/lessons-data.js` | Lesson library and pattern compiler |
| `js/lesson-player.js` | Lesson engine (scoring, modes, highway, results) |
| `js/notation.js` | SVG drum notation renderer |
| `js/plan.js` | Daily plan and lesson library screens |
| `js/hands.js` | Hand-speed trainer (singles/doubles: ladder, endurance, bursts) |
| `js/songs.js` | YouTube play-along |
| `js/chart.js` | Drum-chart readers (MIDI, Clone Hero .mid/.chart/.sng), chart model, video alignment |
| `js/highway.js` | Note highway (lanes with kit icons, hand colours, hit markers) |
| `js/chart-ui.js` | Drum chart panel in the songs screen (notation, highway, scoring) |
| `js/ready-songs.js` | Ready songs (37 available): drumless YouTube video + Clone Hero chart, pre-synced (offsets measured from audio) |
| `tools/sync/` | Offline scripts used to measure those offsets (see its README); `checkvideos.py` checks that all their videos still play |
| `js/encore.js` | In-app Chorus Encore search; fetches only the chart from a .sng via HTTP Range requests |
| `js/guide.js` | Step-by-step "Como fazer?" guides (add a song, Clone Hero / MuseScore download, sync, practice) |
| `js/editor.js` | Exercise editor |
| `js/metronome.js` | Look-ahead scheduler on the Web Audio clock (grid) |
| `js/timing.js` | Judging, session statistics, histogram |
| `js/input.js` | MIDI, keyboard and touch input |
| `js/audio.js` | Clicks, synth drums, audio↔performance clock |
| `js/storage.js` | Players and persistence (localStorage), merge for sync |
| `js/cloud.js`, `js/cloud-config.js` | Optional cloud sync (Firestore REST) |
| `js/wiring.js`, `wiring.html` | Wiring diagram |

## License
[MIT](LICENSE)

Drum sounds in `sounds/` come from the **Pearl Master Studio** kit by *enoe*, via [oramics/sampled](https://github.com/oramics/sampled/tree/master/DRUMS/pearl-master-studio), licensed [Creative Commons Attribution 3.0](https://creativecommons.org/licenses/by/3.0/). They were converted to mono, trimmed and normalised.

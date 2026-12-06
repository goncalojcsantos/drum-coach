# Drum Coach

A drum practice app for iPad and the Alesis Nitro Mesh kit. It runs in a browser, has no build step, and stores data only on the device. The app text is in Portuguese (Portugal).

## Running it on the iPad
1. Host this folder on GitHub Pages (or any HTTPS host).
2. On the iPad, open the page in the free **Web MIDI Browser** app. Safari can't read MIDI.
3. Connect the module's USB-B port to the iPad. The iPad Pro has a single USB-C port, so plug a USB-C hub with USB-A and a 3.5 mm audio out into the iPad's own port. The Magic Keyboard's USB-C port only charges, so use it to keep the iPad powered. Run a 3.5 mm cable from the hub's audio out to the module's **AUX IN**, and plug wired headphones into the module.
4. In the app, go to **Configurar** and run the pad setup and timing calibration.

## Features (Phase 1)
- Players: each has their own goal, metronome settings, history and streak. Pad map and calibration are shared.
- Metronome on the Web Audio clock: subdivisions, accent, count-in, gap click (*clique com pausas*), speed trainer, tap tempo.
- Judges every hit against the grid: perfect/early/late, average offset (rushing/dragging), consistency, streak, histogram, coaching tips.
- Scrolling timeline of hits per drum, plus a kit view with dynamics (velocity) statistics.
- Pad setup wizard and latency calibration.
- Progress: daily goal ring, 14-day chart, session history.

## Development
Serve the folder over HTTP (for example, `python -m http.server`) and open `http://localhost:8000`. The keyboard plays the kit in test mode: Z kick, X snare, C hi-hat, V open hi-hat, A/S/D toms, Q crash, W ride. Add `?debug` to the URL to expose `window.__dc` for testing.

Code: `js/main.js` (UI), `js/metronome.js` (scheduler and grid), `js/timing.js` (judging and stats), `js/input.js` (MIDI, keyboard, touch), `js/audio.js` (clicks and synth drums), `js/storage.js` (players and persistence), `js/kit.js` (pads and note map).

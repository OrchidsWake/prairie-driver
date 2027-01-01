# Prairie Driver (beta)

A phone app for school bus drivers: clock in and out by kind of work, a timesheet laid out for the portal, runs with GPS voice turn-by-turn navigation, and news.

Install: open the site on your phone and choose "Add to Home screen" / "Install app".

Privacy: this repository holds no student, route or pay data. Runs and entries are saved only on the phone that uses the app.

Maps © OpenStreetMap contributors. Routing for new routes: OSRM. Address lookup: Nominatim.

## Built-in voices
Navigation can speak with built-in natural voices that run on the phone (no internet needed after a one-time download).
- Engine: ONNX Runtime Web 1.18 (MIT) and piper-phonemize / espeak-ng data (from @diffusionstudio/piper-wasm, MIT wrapper; espeak-ng is GPL-3.0), in `tts/`.
- Voices: Piper `en_US-libritts_r-medium` (904 speakers; dataset LibriTTS-R, CC BY 4.0; fine-tuned from the lessac voice). Downloaded from huggingface.co/rhasspy/piper-voices on first use.
- Before a company-wide rollout, confirm the voice and engine licences fit commercial use, or swap in voices with clear commercial licences.

# Prairie Driver (beta)

A phone app for school bus drivers: clock in and out by kind of work, a timesheet laid out for the portal, runs with GPS voice turn-by-turn navigation, and news.

Install: open the site on your phone and choose "Add to Home screen" / "Install app".

Privacy: this repository holds no student, route or pay data. Runs and entries are saved only on the phone that uses the app.

Maps © OpenStreetMap contributors. Routing for new routes: OSRM. Address lookup: Nominatim.

## Built-in voices
Navigation can speak with built-in natural voices made on the phone (no internet needed after a one-time download of about 115 MB).
- Engine: kokoro-js 1.2 (Apache-2.0) with ONNX Runtime Web (MIT), in `tts2/`. Its phonemizer includes espeak-ng (GPL-3.0).
- Voices: Kokoro-82M v1.0 (Apache-2.0), 8 voices picked by the driver team (Warm, Crisp, Bright, Flat, male and female). The model is downloaded from huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX on first use.
- Directions are prepared ahead while driving. If one isn't ready within 3 seconds, the phone's own voice says it instead, so nothing is late.

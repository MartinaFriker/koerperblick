# Körperblick

A web app for the Meta Quest 3 (WebXR, runs in the Quest browser): the inside of the body appears on a real person standing in front of the viewer. First topic: digestion. It also runs on a computer, tablet or phone with a neutral figure. App texts are in High German with Swiss spelling.

Design: `docs/superpowers/specs/2026-12-30-koerperblick-design.md`. Live: https://martinafriker.github.io/koerperblick/.

## Using it

- **Level:** 1 to 3 stars for the Swiss school cycles 1 to 3 (`einfach`, `mittel`, `genau`: number of parts and length of the texts; no Latin names anywhere).
- **View:** *Mit VR-Brille an einer echten Person im Raum*, *Mit VR-Brille ohne echte Person* (a figure in the room), *Am Laptop, Tablet oder Smartphone*.
- Tap a part or its label: its name and explanation appear as text. *Vorlesen* (loudspeaker) reads the text on show. *Grösser* / *Kleiner* enlarges the part in its place.
- *Hineinschauen* opens the front wall of hollow parts (gullet, stomach, bowel).
- *Essen geben* offers an apple, bread and a banana. Screen: drag to the mouth or tap. Headset: take it with the trigger or a pinch (hold, or press once) and bring it to the mouth, or aim at the face and let go or press again; a pulsing arrow shows the mouth and turns green when the aim is good enough; the board works too. Then the whole way through the body is shown, the organ at work opens by itself. The numbered steps lead to any part of the journey. Tapping a part on the way explains it; *Weiter* goes on with the same step. A tap beside the figure changes nothing.
- *Reise automatisch vorlesen* (start page): switched off, the journey runs quietly and only the loudspeaker button reads.
- Keyboard: Tab reaches a list of the parts and all buttons, the arrow keys turn the figure, Escape goes back one level.
- The choice is kept in the link: `?level=mittel&view=person&sound=auto`. Nothing is stored or sent; the app never reads the camera image.

### Fitting to a person

The person stands still, facing the viewer, arms slightly away from the body. Aim with the controller (or hand) and press: 1. the floor between the feet, 2. the top of the head, 3. and 4. both shoulders. Fine-tune with the buttons or thumbsticks (right: move, left: width and belly height), then *Passt*. If the person moves: *Neu anpassen*; *Abbrechen* brings the old fit back. Hold a fine-tuning button to repeat it. In the view, the thumbstick zooms the selected part. The buttons stand left and right of the body, the text above the head; they come along when the viewer walks around. Without a real person: hold both triggers (or pinch with both hands) and turn the hands, or push the thumbstick sideways, to turn the figure.

## Changing texts

Edit `docs/texte-verdauung.md`, then run `npm run content` and `npm test`. New texts need new recordings: `npm run voice`.

## Voice

Two free voices, chosen on the start page: Thorsten and Kerstin (both CC0), spoken by [Piper](https://github.com/OHF-Voice/piper1-gpl). One file per line: `assets/voice/<voice>/<key>.m4a`. After a change of texts run `npm run voice` (macOS, `uv`); a test fails as long as recordings and texts differ. It needs the `.onnx` and `.onnx.json` files of `de_DE-kerstin-low` and `de_DE-thorsten-high` from [piper-voices](https://huggingface.co/rhasspy/piper-voices/tree/main/de/de_DE) in `tools/source/voices/`. Words with ss: see `tools/spoken.mjs`. If a recording is missing, a German voice of the device speaks; without one, the text is shown.

## 3D model

Organs: BodyParts3D, © The Database Center for Life Science licensed under CC Attribution 4.0 International. Simplified, merged, moved and coloured. Of the teeth only the crowns are kept. The figure, the gums, the stomach lining, the bowel exit, the piece between throat and gullet and the (strongly simplified) blood lines are our own.

To rebuild: put the needed `FJ*.obj` files (listed in `tools/build-model.mjs`) from [isa_BP3D_4.0_obj_99.zip](https://dbarchive.biosciencedbc.jp/en/bodyparts3d/download.html) in `tools/source/`, then `npm install` and `npm run model`. Check with `tools/inspect-model.html`. The figure (`tools/figure.mjs`) needs no source files: `npm run figure`.

## Development

No build step for the app. Serve the folder, e.g. `python3 -m http.server 8648`; tests: `npm test`. `&emulate=1` emulates a Quest 3 ([IWER](https://github.com/meta-quest/immersive-web-emulation-runtime)); `window.xrDevice` moves the controllers, `window.koerperblick` shows the state. Bump `VERSION` in `sw.js` on every release.

`js/fit.js` turns aimed points into a `Fit`; `js/body.js` only needs a `Fit`. Automatic following could be added later as another source of fits.

### To check on a real headset

- Are both voices loud and clear enough? Can the food be grabbed with controllers and with bare hands?
- Does the body fit an adult and a child? Do the organs seem to be inside the body?
- Is the picture smooth (72 frames per second), also with 3 stars?
- Are labels and board readable? Does it work with bare hands?
- Take the headset off during the process and put it on again; re-centre the view.

## Libraries

Three.js 0.169.0 and IWER (only for `&emulate=1`) lie in `vendor/`. The app loads nothing from other servers; `tests/privacy.test.js` watches over this.

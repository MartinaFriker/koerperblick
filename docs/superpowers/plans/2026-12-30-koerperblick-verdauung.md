# Körperblick – Fitting and Digestion Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A Quest 3 web app that shows the digestive organs in place on a real standing person (or a neutral figure), with labels, speech, zoom in place and a narrated digestion sequence on three levels.

**Architecture:** Pure, DOM-free modules (settings, content, fit, zoom, sequence, food path) are unit-tested in Node. One Three.js `BodyView` renders the body from a `Fit` and is driven by two front ends: flat (mouse/touch) and XR (controller or hand ray). A Node tool turns the BodyParts3D source meshes into one small GLB per theme.

**Tech Stack:** HTML/CSS/ES modules without a build step, Three.js 0.169.0 from jsDelivr, WebXR `immersive-ar`, IWER 2.8.0 for emulation, `node --test`; dev-only npm packages `three@0.169.0` and `meshoptimizer`.

**Spec:** `docs/superpowers/specs/2026-12-30-koerperblick-design.md`

## Global Constraints

- Swiss spelling (never ß). Code comments in English, app texts in High German.
- No Latin names on any level. Banned: Duodenum, Aorta, Femur, Bizeps, Ösophagus, Jejunum, Ileum, Kolon, Pankreas, Rektum, Mukosa.
- The figure has no sex: own smooth outline, never the BodyParts3D skin (FJ2810).
- Camera images are never read, stored or sent. Nothing is stored; settings live in the link.
- Credit in the app: «BodyParts3D, © The Database Center for Life Science licensed under CC Attribution 4.0 International» plus a note on our changes.
- Budget: ≤ 150'000 triangles, ≤ 100 draw calls, 72 fps on the headset.
- Zoom up to 4×; forward shift at most 0.10 m and only when the part is hidden.
- Publishing only after Martina's explicit yes.

## Findings the tasks rely on

- Source: mm, Z up, front is −Y, the person's left is +X. App: metres, Y up, front +Z, left +X: `(x, z + 78, −y) / 1000`. Floor is y = 0.
- Model landmarks in app metres: hip 0.878, shoulder 1.438, chin 1.503, top 1.719; shoulder points 0.40 apart.
- Archive `isa_BP3D_4.0_obj_99.zip` alone holds every part. The unpacked parts are in `tools/source/` (git-ignored).
- Small bowel pieces FJ2574–2598, 2600–2628 touch each other (≤ 3 mm) but are numbered out of order. The chain starts at FJ2573 → FJ2606 and ends at FJ2574 → FJ2599.
- There is a 25 mm gap between throat (FJ2770) and gullet (FJ2563).

## Review Focus

1. Implausible fitting points (shoulder above head, points on one spot, aiming at the sky): spoken hint and that point again, never a broken model. → Task 3, Task 8
2. Quick repeated taps while the voice speaks: the newest announcement wins, no overlap. → Task 5
3. A voice file is missing or fails: the text shows and the sequence still moves on. → Task 5
4. Refit, level change or info button while zoomed: zoom returns to 1 first, nothing stays enlarged or pale. → Task 4
5. Headset taken off or session ended mid-sequence: speech stops, the start page is usable again. → Task 8

---

### Task 1: Project, settings and start page

**Files:** Create `package.json`, `index.html`, `css/style.css`, `js/settings.js`, `js/start.js`; Test `tests/settings.test.js`

**Interfaces – Produces:**
`parseSettings(search: string) -> {level, theme, view}`, `serializeSettings(s) -> string`; `LEVELS = ['einfach','mittel','genau']`, `THEMES = ['verdauung']`, `VIEWS = ['person','figur','bildschirm']`.

- [ ] Test: `parseSettings('')` equals `{level:'einfach', theme:'verdauung', view:'bildschirm'}`; `parseSettings('?level=genau&view=person')` keeps both; `?level=xyz&view=` falls back to the defaults; `parseSettings('?' + serializeSettings(s))` equals `s` for all 9 level/view pairs.
- [ ] Run `npm test`, expect FAIL (module missing). Implement. Run, expect PASS.
- [ ] Start page: big buttons for level and view, *Starten*, copyable link, credit footer. The two headset views are enabled only if `isSessionSupported('immersive-ar')`; otherwise tapping one explains that the page must be opened in the headset's browser.
- [ ] `git init`, commit spec, plan and task.

### Task 2: Model file and food path

**Files:** Create `tools/build-model.mjs`, `assets/verdauung.glb`, `assets/verdauung-path.json`; Test `tests/model.test.js`

**Interfaces – Produces:** GLB with one mesh per part id: `zaehne, zunge, speicheldruesen, speiseroehre, magen, leber, gallenblase, bauchspeicheldruese, zwoelffingerdarm, duenndarm, blinddarm, dickdarm, enddarm`. Path JSON: `{points: [[x,y,z]…], marks: {mund, magen, duenndarm, dickdarm, enddarm, ende}}` where marks are indices into `points`.

| Part | Source files |
|---|---|
| zaehne / zunge / speicheldruesen | FJ1254–1281 / 2761 / 2765–2768 |
| speiseroehre | 2770 and 2563, joined by a short tube |
| magen / zwoelffingerdarm | 2564 / 2573 |
| duenndarm | 2574–2598, 2600–2628 |
| blinddarm / dickdarm / enddarm | 2599, 2565 / 2566, 2567, 2572, 2568–2570 / 2571 |
| leber / gallenblase / bauchspeicheldruese | 2816, 2818–2824 / 2817 / 1895 |

- [ ] Test: all 13 meshes exist; total triangles ≤ 120'000; every vertex lies within x ±0.35, y 0–1.75, z ±0.30; `marks` strictly increase; no path step is longer than 0.03; the path starts at y > 1.45 and ends at y < 0.85; file size ≤ 4 MB.
- [ ] Run, expect FAIL. Implement: weld, simplify with meshoptimizer (error limit 0.2 %), smooth normals, write GLB with `GLTFExporter`. Path: walk the bowel pieces by nearest touching neighbour from FJ2606 to FJ2574, take each piece's centre line, then resample to 0.01 steps.
- [ ] Run tests, expect PASS. View the GLB with the path drawn in `tools/inspect.html`; the path must stay inside the organs. Commit.

### Task 3: Fitting maths

**Files:** Create `js/fit.js`; Test `tests/fit.test.js`

**Interfaces – Produces:**
- `rayToFloor(ray, floorY) -> Vec3|null`, `rayToPlane(ray, floorPoint, viewer) -> Vec3|null` (vertical plane through `floorPoint`, facing the viewer). `ray = {origin, direction}`, `Vec3 = [x,y,z]`.
- `checkPoint(kind: 'boden'|'kopf'|'schulter1'|'schulter2', point, earlier) -> null | hintKey`
- `makeFit({boden, kopf, schulter1, schulter2, viewer}) -> Fit`; `Fit = {position, yaw, height, shoulderY, hipY, widthScale, headScale}`
- `defaultFit(position, yaw) -> Fit` (height 1.70), `adjustFit(fit, {dx, dz, turn, width, torso}) -> Fit`
- `warpPoint(fit, [x,y,z]) -> [x,y,z]` in the person's local space, `transformFit(fit, matrix) -> Fit`

Rules: hipY = shoulderY · 0.611. Heights map piecewise through floor, hip, shoulder and top. widthScale = shoulder distance / 0.40, for x and z below the shoulder; headScale = (height − shoulderY) / 0.281, for x and z above the chin; smooth blend in between. Accepted: height 0.90–2.10; shoulders at 70–90 % of the height, 0.20–0.60 apart, level within 0.12.

- [ ] Tests: an adult made from the model landmarks gives an identity warp (± 1 mm); a child (height 1.25, shoulders at 1.01 and 0.29 apart) maps top, shoulder and hip exactly, and y stays monotonic over 100 samples; both shoulder orders give the same `Fit`; `yaw` faces the viewer; an upward ray to the floor gives `null`; shoulder above head, both shoulders on one spot and a height of 0.4 each return a hint key; a `transformFit` round trip restores the fit.
- [ ] Run, expect FAIL. Implement. Run, expect PASS. Commit.

### Task 4: Content and zoom state

**Files:** Create `content/verdauung.json`, `js/content.js`, `js/zoom.js`; Test `tests/content.test.js`, `tests/zoom.test.js`

**Interfaces – Produces:**
- JSON: `{title, parts: [{id, mesh, name, levels: {einfach?, mittel?, genau?}, connected: [id]}], steps: [{id, part, from, to, text: {einfach, mittel, genau}}], ui: {key: text}}`. A part without a text on a level is not shown as its own part there; `from`/`to` are path marks.
- `partsFor(theme, level) -> Part[]`, `partText(theme, id, level)`, `voiceLines(theme) -> [{key, text}]` with keys `name-<id>`, `teil-<id>-<level>`, `schritt-<id>-<level>`, `ui-<key>`.
- `createZoom(parts) -> {select(id|null), by(factor), reset(), state}`; `state = {id, scale, group: Set, pale: Set}`

Parts per level follow the table in the spec. At *einfach* and *mittel*, teeth and tongue belong to «Mund», Zwölffingerdarm to «Dünndarm», Blinddarm to «Dickdarm». Steps: kauen, schlucken, magen, duenndarm, dickdarm, ausscheiden.

- [ ] Tests: part ids per level equal the spec table; every shown part has a name and text; every step has all three texts; no banned word and no ß in any string; every `mesh`, mark and `connected` id exists; *einfach* sentences have ≤ 10 words; voice keys are unique.
- [ ] Tests: scale is clamped to 1–4; group = part + direct neighbours; everything else is pale only while scale > 1; selecting another part, `select(null)` and `reset()` return the scale to 1.
- [ ] Run, expect FAIL. Implement and write all German texts. Run, expect PASS. Commit.

### Task 5: Voice and sequence

**Files:** Create `js/audio.js`, `js/sequence.js`, `tools/make-voice.mjs`, `assets/voice/platzhalter/*.m4a`; Test `tests/sequence.test.js`

**Interfaces – Produces:**
- `createVoice(ctx, baseUrl) -> {say(key, text) -> Promise<'done'|'stopped'>, stop(), pause(), resume()}`. A new `say` stops the current one. A missing file resolves after the reading time (0.4 s per word, at least 2 s).
- `createSequence(steps, level, say) -> {start(), pause(), resume(), stop(), onStep(cb), progress(now) -> {step, t}}`; the next step starts when `say` resolves with `'done'`.

- [ ] Tests with a fake `say`: steps run in order; `stop()` in step 2 means step 3 never starts; `'stopped'` does not advance; pause holds `t`; `start()` twice restarts at step 1 without parallel runs. `readingTime` for 10 words is 4 s. `tools/make-voice.mjs --check` lists missing keys (run by hand, not part of `npm test`).
- [ ] Run, expect FAIL. Implement; generate the placeholder voice with the Mac's built-in `say` and `afconvert`. It is for local testing only (git-ignored) and must be replaced by Martina's recordings or a freely licensed voice before publishing; without the files, text still shows. Run, expect PASS. Commit.

### Task 6: Body view

**Files:** Create `js/outline.js`, `js/body.js`, `js/labels.js`, `js/food.js`; Test `tests/labels.test.js`, `tests/food.test.js`

**Interfaces – Produces:**
- `createBodyView({THREE, gltf, path, theme, level}) -> {group, setFit(fit), select(id), setZoom(state), setStep(step, t), pick(raycaster) -> id|null, update(dt, camera), dispose()}`
- `layoutLabels(anchors, height) -> positions` (left and right columns, no overlap); `foodAt(path, from, to, t) -> {point, color}`

- [ ] Tests: 13 labels at 0.06 height never overlap and keep the vertical order of their anchors; `foodAt` at t = 0 and 1 returns the mark points and stays on the path between them.
- [ ] Run, expect FAIL. Implement: warp vertices once per `setFit`; own outline from smooth tubes and ellipsoids without facial or sexual features; dark soft «window» drawn first and behind the organs; friendly colours as in `tools/inspect.html`; selected part glows; pale parts at opacity 0.15. Zoom scales the group about the selected part's centre, eased over 0.4 s; covering parts turn transparent first, then a shift ≤ 0.10 m only if the part is still hidden. Stomach lining = inner shell, visible when selected; anus = small ring at the lower end of `enddarm`.
- [ ] Run, expect PASS. Commit.

### Task 7: Screen version

**Files:** Create `js/flat.js`; Modify `js/start.js`

**Interfaces – Produces:** `startFlat(settings, assets) -> Promise<void>` (resolves on close); shared `createController(view, voice, sequence, zoom) -> {tap(id), info(), zoomBy(f), back(), pause(), again(), close()}` in `js/controller.js`, also used by Task 8.

- [ ] Test `tests/controller.test.js` with fakes: `tap` selects and says `name-<id>`; `info` with a selection says `teil-…`, without one starts the sequence and resets the zoom; `back` resets the zoom; `close` stops speech and sequence.
- [ ] Run, expect FAIL. Implement: drag turns, tap selects, wheel/pinch zooms the selected part (without selection the camera), buttons Info, Pause/Weiter, Nochmals, Zurück, Schliessen; the spoken text also shows as a caption. Run, expect PASS.
- [ ] Check in the browser at 1280×800 and 375×812: tap each part, zoom to 4×, run the whole sequence, no console errors. Commit.

### Task 8: Headset version

**Files:** Create `js/xr/session.js`, `js/xr/pointer.js`, `js/xr/fit-flow.js`, `js/xr/panel.js`, `js/xr/emulate.js`; Test `tests/fit-flow.test.js`

**Interfaces:** Consumes `fit.js`, `createBodyView`, `createController`. Produces `startXR(session, settings, assets) -> Promise<void>`; `createFitFlow(say) -> {point(ray, viewer), adjust(delta), confirm(), state}` with states `boden, kopf, schulter1, schulter2, fein, fertig`.

- [ ] Tests: four good rays lead to `fein`, `confirm` to `fertig`; an implausible point keeps the state and says the hint; a ray that hits nothing keeps the state.
- [ ] Run, expect FAIL. Implement: request `immersive-ar` with optional `local-floor`, `hand-tracking`; trigger or pinch = tap; right stick zooms or, in `fein`, moves and turns; left stick changes width and torso. Panel beside the person with Info, Pause, Nochmals, +, −, Zurück, Neu anpassen, Beenden, so everything also works by hand ray. View *figur* skips fitting and stands 1.8 m ahead. Reference space `reset`: apply `transformFit` if `event.transform` exists, otherwise ask for a new fit. Session `end` or `visibilitychange` to hidden stops the speech.
- [ ] Run, expect PASS. In the emulator (`&emulate=1`): do the fitting, tap, zoom, sequence, refit while zoomed, and end the session mid-sequence. Draw calls ≤ 100 (`renderer.info`). Commit.

### Task 9: Offline use and documentation

**Files:** Create `sw.js`, `manifest.webmanifest`, `icons/`, `README.md`, `tests/sw.test.js`

- [ ] Test: every file under `js/`, `css/`, `content/` and `assets/` is listed in `sw.js`; only caches starting with `koerperblick-app-` are deleted.
- [ ] Run, expect FAIL. Implement after the pattern in rechentraining. README: use, fitting guide, text editing, voice import, credits, headset test checklist (fit on an adult and a child, depth look, frame rate, hand ray). Run all tests, expect PASS. Commit.
- [ ] Hand over to Martina: texts to read, then ask about publishing for the headset test.

# U-Bahn

A dream, in the browser: Alan wakes in an attic in Szczecin, the corridor turns out to be an U-Bahn platform, and a
full-sized yellow train driven by a moose takes him across the water to Berlin, where his mother is waiting.

    npm install
    npm run dev      # http://localhost:5188
    npm run build    # static site in dist/

**Controls** – W A S D or arrows to walk (Shift: faster), mouse to look, `E` to act, `Q` to stand up, `N` to close your
eyes and skip the ride, `V` for Alan's own view. On a phone: left stick, drag, and tap the prompts. Nothing can be
lost and nothing is timed. *Calm picture* removes camera movement; sound can be switched off.

**Make it yours** – put a photo of your rose reproduction at `public/custom/rose.jpg`. All texts are in `src/i18n.js`.
Alan and his mother are built by `tools/build-human.mjs [alan|mother]` (sweater colour: `WOOL`, scarf: `RAINBOW`), the apartment by `src/world/apartment.js`.

**Tools** – `npm run assets` downloads and prepares models and textures again. `npm run bake` (while `npm run dev` runs)
bakes the indirect light again; do this after changing rooms or lamps. `tools/play.mjs` runs scripted screenshots.

Built with three.js and N8AO. Textures and furniture: Poly Haven (CC0). Human base: MakeHuman (CC0).
Code: AGPL-3.0, see `LICENSE`.

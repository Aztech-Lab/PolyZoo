# PolyZoo

**LLM agents negotiate every trade in a four-player property game, and rewrite their own playbooks after every
generation.** PolyZoo is a playground for multi-agent negotiation and recursive self-improvement (RSI): the engine
checks and executes every deal, the dice are seeded and every score is exact, so you can see what the agents say,
what they do, and what each decision was worth.

- **Watch:** https://aztech-lab.github.io/PolyZoo/ (every game and RSI run, with each agent's private reasoning next
  to what it tells the table; updated live while experiments run)
- **Data:** https://huggingface.co/datasets/hwang714/rsi-polyzoo (every run, game and playbook version as JSON; the
  site reads from there)
- A paper on what the agents learn is in preparation.
- **License:** the data on Hugging Face is CC BY-NC 4.0. The code has several contributors and is not yet under an
  open-source license; please ask (open an issue) before reusing it.

## The paper-town story

https://aztech-lab.github.io/PolyZoo/play/ explains the whole idea in about four minutes: a pop-up paper town drawn
with three.js, where four origami animals (the agents) buy land, haggle, and rewrite their notebooks between rounds.
You can answer real offers yourself and compare your choices with the AI's. Everything is a recording of one RSI run
(`?run=ds_r3` or `?run=gm_r3`); no model is called and nothing is computed on a server.

- Source: `web/play/` (`src/` for the scene, `build_story.py` turns saved runs into small story files, `build.mjs` bundles).
- Rebuild: `cd web/play && npm install && npm run build`; new recordings: `.venv/bin/python web/play/build_story.py RUN_ID`.
  The built files in `web/play/dist/` are part of the repo, so the site build needs no Node.
- The bundles include [three.js](https://threejs.org) (MIT License, `web/play/dist/three-LICENSE.txt`).
- About 160 KB in total, compressed. Frames are drawn only while something moves (none while you read or pause), at most
  60 a second, with fewer pixels on slow devices.

## Watch games in the browser

**Public replays:** https://aztech-lab.github.io/PolyZoo/ (every saved game and RSI run; built and published by `.github/workflows/pages.yml` on every push to `main`). The site reads its data from the [Hugging Face dataset](https://huggingface.co/datasets/hwang714/rsi-polyzoo) and checks it every minute, so new runs and generations appear without a rebuild; the copy built into the site is the fallback. The public site is static: the browser does all the playing back and drawing, and live games and accounts are off. To build it yourself: `.venv/bin/python web/build_static.py` (writes `_site/`).

The full version, with live games and accounts, runs locally:

```
.venv/bin/python web/server.py        # then open http://localhost:8765
```

- **Matches**: one match = one whole RSI run (for example 12 rounds of 4 tables). It plays back in one go on a pop-up paper town: the animals roll, buy, haggle and pay; after each round every agent rewrites its notebook, the page turns, and the next round starts. *Highlights* (a bit over a minute per round) shows the one to three most telling negotiations of a round in full, *Everything* plays every step. The bar at the bottom covers the whole match; tables can be switched, and a click on a notebook opens the notes. Playing (back to the start, play, step, speed) sits at the foot of the board, what to show (highlights, bubbles, thoughts, flat board) at its top right. *Bubbles* shows what each agent thinks, says and decides above its animal's head: first the thought, then the words and the decision; click one to pause and read all of it. Switched off, the words appear in a card below instead. **Color on the town means one thing: who.** Each animal has a color, and so have its houses, bubbles and lines; the districts are plain paper, told apart by their buildings, the name on the ground and a small sign on the road squares and in the player cards. A district takes a color only when one player owns all of it. While two animals haggle, the properties on offer are ringed, a dotted line runs to the player who would get them, and *If agreed* shows what the deal would do to each score. The gauge at the top left follows the skill that the notes are about: how many times the list price the agents offer for land, round by round; the end card compares the first round with the last, whether or not it improved. `Flat board` switches to the 2D board, which is also what devices without 3D get. The town is drawn on the viewer's device, only while something moves (`web/static/match.js` runs the match, `web/static/town.js` is the 3D bundle built from `web/play/src/stage.js` by `cd web/play && npm run build`; about 120 KB compressed, loaded when a game opens).
- **Ways into a match**: the green buttons. On the home page: *Watch a match*, the banner with the paper town, *Watch replay* on every match card and the list at the bottom. On a match's market page: a strip with one chip per round (a click starts the match at that round), *Watch round N* beside the chart, and *Watch* on every table. The banner's picture (`web/static/town.webp`) is a still of the real board; its bubbles replay a real haggle from that match.
- **Replays**: every saved game (`logs/`, and every game of an RSI run in `runs/`) plays back as an animated board with the agents' messages, private thoughts, offers and trades. Games saved before 2026-12-11 have no step-by-step timeline; they are rebuilt on the fly by replaying the recorded decisions on the same dice (`web/replay.py`, exact for all existing logs; no model calls, nothing on disk changes).
- **RSI market** (`#run=<run>`): one page per RSI run in `runs/`, drawn like a stock chart. One candle per playbook version of an agent: open = the previous version's average score (v000: the table average), close = this version's average, wicks = its best and worst game, rungs = words changed in the playbook (one rung = a round number of words). Below: decision indicators per version (bid/ask premium, self-harming accepts, edge, ...; also the LLM analyst's proposed metrics), and an inspector with the agent's own changelog, the playbook with a word diff against the previous version, and that version's games. Links: `#run=<run>&l=<A-D>&v=<version>`.
- **Score K-lines in a game**: one candle per dice roll and player (open/close = score before/after the roll, wicks = extremes in between); click a candle to jump there.
- **Languages**: English (default) and Chinese, switch top right. Strings live in `web/static/i18n.js`.
- **Look**: mono editorial in an ink-wash key: ink on warm paper, many gray steps instead of black rules. Sections sit on paper cards a step lighter than the page, with wells a step darker; countable marks; a few dark panels. Series are told apart by lightness (the agent in focus is ink, the others step down a gray ladder). Candles are ink only: hollow = up, filled = down. One accent color marks the item in focus (selected candle/version, player on turn, live game). Players are told apart by ink tokens (solid, graphite, gray, hollow, ...) plus their letter; property groups by textures.
- **Color switch** (top right, remembered): a pale coral/teal layer over the mono base. In charts and logs, teal = gain / up / better and coral = loss / down / worse (candles, volume rungs, score changes, accept/reject, the playbook diff). On the board, color keeps every gray step and adds the hue of each group's name (the engine names groups by color), turning the grays into light pastels. Colored lines are pale (about 2.5:1 on the paper, drawn thicker); text stays at 4.5:1 or more. Shape cues stay (hollow / filled, ▲ / ▼), so color is never the only cue.
- **The board** (ink wash: many gray steps, lightness carries meaning): each street has a group band whose darkness = price tier, so the board darkens from the cheapest group to the dearest as you go round. Tile kinds sit on their own gray step: streets are the brightest cards, empty lots sink toward the paper, corners are mid gray, and Start is the one ink block. Tiles are set apart by paper gaps, not lines. Stations, tax squares, card squares and corners carry line icons. A legend in the board center names every group, cheap → dear.
- **The board as a record**: a tile's tint = rent collected there so far (4 steps, relative to the hottest tile; in the group's hue with color on). One small mark per landing, told apart by shape: square = bought, dot = paid rent or tax, ring = just landed. Tiles flash on a purchase or a payment.
- **New game**: rule bots (free) or an Ollama model (costs tokens on your Ollama plan, about 300k for a 40-roll, 4-player game). One live game at a time; it is saved to `logs/` when it ends.
- **Accounts**: anyone can watch everything. Starting or stopping a game needs an account (top right; the server checks every request). New people register on the page with the team's initial password (the invite code); each person can change their own display name and password in the account dialog. Admins also get the **Accounts** page (`#admin`): every account with role, registration time, last sign-in and sign-in count; make admin / member, reset a password, remove; change the initial password or close registration; and the activity log. From the command line:

  ```
  .venv/bin/python web/auth.py list
  .venv/bin/python web/auth.py add NAME [--admin]   # prints a random password once (--ask to type one)
  .venv/bin/python web/auth.py passwd NAME | remove NAME | role NAME admin|member
  .venv/bin/python web/auth.py invite [set CODE | off]
  ```

  Everything lives in `.auth/` (git-ignored, owner-only): scrypt password hashes, hashed sign-in tokens (14 days), the invite code, and `audit.log`. Five wrong passwords lock an account for 15 minutes; wrong invite codes count against the address. The last admin cannot be removed or demoted. The cookie is HttpOnly and SameSite=Strict, and gets the Secure flag behind an HTTPS proxy (`X-Forwarded-Proto: https`); only sign in over HTTPS once the site is online. `web/auth.py` knows nothing about the game, so other tools can reuse it.
- Links can jump to a moment: `#replay=<id>&at=<roll>&speed=<x>`.
- Listens on 127.0.0.1 only. Standard library only, no front-end dependencies (charts are hand-written SVG in `web/static/charts.js`). Tests: `.venv/bin/python web/test_web.py`.

---
name: product-demo
description: Make a short launch film of a web app feature with Product Demo, from the app's real screens. Use when the user asks for a launch video, product film, feature announcement or demo video of their web app.
---

# Make a launch film with Product Demo

Before planning a film or revision, open both reference sheets in the package. Read `web/server/astra/film-01.jpg` and `web/server/astra/film-06.jpg` from left to right, five frames per row. Identify a visible handoff in each. Decide what real object will carry through this film, where the camera will move and when the viewer gets to read the result. Change the treatment for each product. Avoid washed-out gradients, generic card stacks, scan lines and unexplained reversals.

Compare three visual ideas for the same real action. Keep a test batch on the same app, source material and result. Sketch the opening, change and proof without captions. Pick a transformation that needs this particular input. Link the shape or timing of the graphic to a measured result. Check that it still makes sense with the text hidden. When a shape represents a number, measure its full length in the rendered still, including any fixed tail. Confirm the ratio against the real data.

Plan the light for the most important frame. Use contact shadows and reflected color where two physical surfaces meet. Give a matte surface a broad soft response and polished details a narrower one. Keep dark areas rich. A flat graphic can use strong tonal contrast instead. Render this frame early and compare it with the references at both full size and thumbnail size.

Use Astra 6.3 as the default director and a separate Astra call as visual reviewer. Read `docs/direction.md` first. Confirm permission to send captures and rendered frames to OpenAI before using the model. If the user wants offline work, use the manual steps and `--offline` on draft and render. Never claim a model review for an unchecked cut.

Prepare three data files: `capture.json`, `film.json` and `brand.json`. Product Demo copies the real screens and renders the film. For Launch, design an original animated illustration in `film.json`. Use the drawing commands in `docs/graphics.md`. Keep it editable as data. Leave the package source unchanged.

Read these before you write the file they describe:

- `docs/capture.md`: steps, locators, parts, sign-in and capture errors
- `docs/film-format.md`: `brand.json`, and `film.json` in the `launch` style, with advice and lint codes
- `docs/graphics.md` covers Launch illustrations and how to animate them.
- `docs/styles/<style>.md`: `film.json` in the `pro-max`, `signal` and `pixel-ember` styles
- `docs/music.md`: the music and the voiceover, which every film has
- `docs/errors.md`: what each `product-demo: <CODE>` message means

They sit in the Product Demo folder, two levels above this skill. `examples/tasks/` there is a complete film that works. Installed in the user's app, that folder is `node_modules/@tread-labs/product-demo`, and the commands below start with `npx`, such as `npx product-demo init my-film`. If Product Demo is not installed, ask before you add it as a dev dependency.

## Rules

1. **Real screens only.** Every product screen is captured from the running app. Do not draw a screen, invent a figure, or change the app to look better.
2. **True words only.** The title and captions say what the feature does, in the app's own words where it has them.
3. **Use a test account with made-up data.** Captures copy what is on screen. Ask the user for one. Never ask for a password in chat. The user makes the login file themselves (`docs/capture.md`, "Sign in to your app").
4. **Steps really click and type.** Do not add a step that pays, sends, deletes, invites or publishes unless the user agreed to it on a test system.
5. **Do not publish.** Do not upload or commit the film, `lifts/` or `auth.json`. Hand over the files and let the user decide.
6. **Every film has music and a voiceover.** Music comes with Product Demo. For anything else, only use files the user gave you and has the right to use. Use `--no-voice` only when the user says they want no voice.
7. **Do not edit `lifts/` or `out/`.** Change `capture.json` or `film.json` and run the command again.

## 1. Understand the feature

Read the code, the pull request or the page, and use the app if you can. Then write down:

- where it starts: the route, and what must be true first (signed in, a setting on, some data)
- the steps a person takes, in order
- the result they get, as the app shows it
- the button and label text, exactly as it appears

A film must show the result. If the app shows nothing after the click, find where the result does appear. If there is nothing to show, tell the user and stop.

Then pick the style, unless the user named one:

| Style | When |
|---|---|
| `launch` | Any feature, and when you want to set each shot |
| `pro-max` | A problem and its answer on whole screens, ending on a number or a list of steps |
| `signal` | Two inputs that join into something new |
| `pixel-ember` | One press with one clear result, in 12 seconds |

For `pro-max`, `signal` and `pixel-ember`, follow that style's page for what to capture and how to write the film. The story plan below and step 3 are for `launch`. Everything else here is for every style.

Then plan the story:

- **Title:** 2 to 4 words.
- **Shots:** 3 or 4. The starting point, the action, the result. An extra shot is only worth it if it shows something new.
- **Big moment:** the best real result, such as a number that lands or a list that fills. This is the `hit`, and it gets the longest shot.
- **Captions:** up to 3. The first and third have at most 3 words, the second at most 5.

Show the user this plan if they are there to answer. A change is cheap now.

### Ask about the voiceover

Ask this now, before you capture. Do not skip it, and do not choose for the user. **Use your question tool**, the one that shows choices to pick from (`AskUserQuestion` in Claude Code). If you have none, ask in chat and wait for the answer.

> **How should the voiceover be made?** A voiceover makes the film much easier to follow.

| Choice | What to say about it |
|---|---|
| **ElevenLabs (Recommended)** | The best sound. You need your own ElevenLabs API key. |
| **Built-in AI voice** | No key needed. **The result may not be as good as ElevenLabs.** |
| **My own recording** | You give one sound file, or one for each scene. |
| **No voiceover** | Music and sound effects only. |

Always tell the user that the built-in voice may not be as good, in the choice itself. If nobody is there to answer, use the built-in voice, and say so and that it may not be as good when you hand over.

## 2. Capture

```bash
product-demo init my-film       # a new folder, from the example. --style <name> for another style
```

Remove the example's `app` folder and logo once you no longer need them. If you have no logo for the user, set `"logo": null` in `brand.json`. Write `capture.json` for the user's app.

- For `launch`, establish the entire screen before moving into a panel. Keep the same object in view across actions. The other styles need the whole screen: lift the element that holds the app.
- For a change, lift the same target before and after. Keep the size and the part names the same.
- Name a part for everything the film will click, light, frame, roll or fly into. Keep each part tight: the button's label, not its row.
- Use `"all": true` for lists.
- Before each lift, `wait` for something that proves the state has arrived.
- Prefer `role`, `label`, `text` and `testid` over `css`.

```bash
product-demo capture my-film
```

Fix every failure. Read the warnings. Then **look at each `lifts/<name>/ref@2x.png`** and check:

- it is the state you meant, fully loaded, with nothing cut off
- it shows no real names, emails, keys or other private data
- numbers agree from one lift to the next

`lifts/<name>/parts.json` holds the size of the lift, and each part's name, box and text. Use it when you frame shots.

## 3. Direct the film

Set the brand and style first. After checking the captures and confirming permission, run `product-demo direct my-film --brief "Show the verified interaction and result"`. Replace the brief with the specific story. Check the reference notes in `out/direction.json` and the resulting edit. The previous edit is in `out/film.before-direct.json`. Do this before adding music.

For Launch, read the three proposed treatments and the lighting decision under `art` in `out/direction.json`. Check the actual illustration in the stills. If a different product could reuse it by changing the words, revise the geometry and motion. Track one recognizable feature through the opening, the real interaction and its result. Avoid placing a graphic on top of important interface details.

### Manual launch editing

Change `film.json` from the example. Keep its `motion`, `background`, `type` and `bookends` settings to begin with: they work together. Replace the words, `shots`, `captions` and `hit`. Remove the sample title parts. Use `bookends.title.graphic` to draw the chosen idea. Leave room for the headline. A detail may return in a later shot or behind the closing signature. Use `bookends.end.proof` to keep a verified result readable alongside the brand. Set `proof.from` to the visible part in the last screen carrying that value. Use the ink background. Pair real parts with `swaps.from` so an object can move to its destination. If the file has a `frames` line, delete it: it would hold the film to the old length.

Fill in `brand.json` with the user's name, colour, address and button text. Ask if you do not know them. If nobody is there to answer, use an address that is clearly made up, such as `yourname.example`, and say so when you hand over. Use a logo made for dark backgrounds.

For each shot:

1. Set `start` and `end` to the lifts.
2. Set `layout.establish` for the opening view and `layout.focus` for the close view. Frame the part people must read, as large as you can.
3. Set the entrance, the exit and `pacing.ui`.
4. Add what happens: a `pointer` click, a `reveal`, a `roll`, `lights` or `swaps`.
5. Add a beat to `pacing.beats` at each moment that matters.

Good pairs from one shot to the next:

- A click, then `dive` into the button's label, then `emerge`.
- `whip`, then `whip`, with the same `whipDist`.
- `drop`, then `drop`, for something new arriving.
- `depth` out of the last shot, with an `overlap` of about 0.3, into the end card.

Neighbouring shots should not share an entrance, an exit or a camera move. Follow a tilted card with a flat one. End the big moment flat.

## 4. Check, look, fix

```bash
product-demo lint my-film
product-demo stills my-film
```

Fix every lint error. Fix warnings too, unless you can say why the film is better without the fix.

Then **open every picture in `my-film/out/stills/` and look at it.** Lint cannot see. The command prints what each still should show. Check:

- it shows what its `eye` line says
- the cursor, light or bracket sits on the right thing
- the pointer lands on the visible control before its state changes
- the result stays legible through the final handoff
- captions are clear of busy parts of the screen
- nothing is cut off, empty or half faded
- it reads at 400 pixels wide, the size of a phone

Change the file and repeat. Lint and stills take seconds, so do most of the work here.

## 5. Music and voice

With no song of the user's, do nothing: `draft` and `render` play one of the songs that come with Product Demo. If the user gave you a song:

```bash
product-demo song my-film --music song.mp3
```

This cuts the film to the song and puts its drop on the big moment. Read `docs/music.md`. Then run `lint` and `stills` again, because the shots have new lengths, and fix what changed. You cannot hear whether the beat is right. Ask the user to listen to `my-film/out/song-preview.m4a`, or say in your hand-over that nobody has.

### Voiceover

`render` stops without one. Do this after the song, in the way the user chose. If you have not asked yet, [ask now](#ask-about-the-voiceover). Write one short line for each scene in `voice.json`, and show the user the lines. See `docs/music.md`.

- **ElevenLabs:** it sends the lines to ElevenLabs and uses the user's credits. The user picks the voice. If `ELEVENLABS_API_KEY` is not set, ask the user to run `npx product-demo voice my-film` in their own terminal: it asks for the key, does not show it and does not save it. Never ask for the key in chat, and never write it in a file.
- **Built-in AI voice:** if you have a speech tool of your own, make one sound file for each scene with it, named `01.mp3`, `02.mp3` and so on, in a folder such as `my-film/lines`, and render with `--voice my-film/lines`. If you have none, run `product-demo voice my-film --built-in`, which uses the computer's voice. Say which one you used, and that it may not be as good as ElevenLabs.
- **Their own recording:** render with `--voice <file or folder>`.
- **No voiceover:** render with `--no-voice`.

## 6. Draft

When every still is right, check the motion:

```bash
product-demo draft my-film
```

For a directed project, let the command finish up to three cuts. Inspect `out/draft.qc.json` and the printed `history.json`. A `REVISE` result keeps the strongest attempt. Check for missing capture evidence before retrying. Use `--polish` to request corrections on a manual edit before music sync. Use `--qc` for one review with no edits. Only use `--share-script` with permission to send narration text.

If you cannot play video, pull frames out and look at them, above all around each cut:

```bash
ffmpeg -i my-film/out/draft.mp4 -vf "fps=6,scale=480:-1,tile=6x6" my-film/out/sheet-%02d.png
```

Look for an empty frame at a cut, two cards in each other's way, a move that is too fast to follow, a cursor over the result, and a caption that leaves too soon. Fix, check stills again, and make another draft only for things stills cannot show.

## 7. Render and hand over

```bash
product-demo render my-film
```

Lines made by `product-demo voice` are used by themselves. Add `--voice <file or folder>` for the user's own recordings, and `--master` if they want it. Use `--music <file>` only for a film you did not cut to a song. Look at `out/poster.png` and a few frames of `out/film.mp4`.

Inspect the final review in `out/film.qc.json`. If it needs revisions, fix the issues and render again. Do not present a failed review as approval.

Tell the user:

- where `out/film.mp4` and `out/poster.png` are
- what the film shows, shot by shot
- anything you could not check, such as the sound, and anything you made up, such as the address
- that `lifts/` and `auth.json` can hold private data, and should be checked or removed before the folder is shared

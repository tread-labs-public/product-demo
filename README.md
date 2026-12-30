# Product Demo

[Open the studio](https://product-demo.testnet.deployontread.com/studio) · [Watch the demo](https://product-demo.testnet.deployontread.com/films/trailer.mp4) · [Follow the tutorial](https://product-demo.testnet.deployontread.com/films/tutorial.mp4)

Enter a public GitHub repository as `owner/name` or paste its root URL, such as `https://github.com/vitejs/vite`. Choose a style and click **Create storyboard**. Edit the scenes and add a screenshot, music or voiceover. Press **Play** to check the mix, then click **Render film**. In the review player, click **Download**.

The [browser studio](https://github.com/tread-labs-public/product-demo/blob/main/web/README.md) reads the project description, file names, interface text and available screenshots. It never runs the repository. Drafts and comments stay in this browser.

[![Product Demo Studio with five storyboard scenes and controls for the headline, timing and color](https://github.com/tread-labs-public/product-demo/raw/main/.github/assets/editor.png)](https://product-demo.testnet.deployontread.com/studio)

## Capture a running app locally

The Product Demo package copies real parts of your web app and turns them into a short launch film, with a title, camera moves, captions, sound effects and an end card. You describe the film in JSON, and it renders on your own machine.

It does not record the screen. It copies the page itself, so text stays sharp when the camera moves in close.

## What you need

- [Node.js](https://nodejs.org) 20.14 or later
- [Google Chrome](https://www.google.com/chrome/)
- [ffmpeg](https://ffmpeg.org/download.html), which also brings `ffprobe`

If Chrome or ffmpeg is in an unusual place, set `CHROME`, `FFMPEG` or `FFPROBE` to its path. In a container where Chrome's sandbox cannot start, set `PRODUCT_DEMO_NO_SANDBOX=1`, and only capture pages you trust.

## Quick start

Install it in the project of the app you want to film:

```bash
npm install --save-dev @tread-labs/product-demo
```

Install it before you use `npx`. Without that, `npx product-demo` fetches a different package that has the same short name.

Make the example film first. It shows a task app included with Product Demo.

**Astra 6.3 directs the film and reviews each cut independently.** Sign in with a recent Codex command line or set `OPENAI_API_KEY`. The `direct` step sends the brief, edit, selected brand details and capture images to OpenAI. It enables up to two automatic revisions per draft or export. Each review sends 48 video frames. Revisions send the reviewed frames and direction inputs again. Skip `direct` for the local example without model calls. [See what is shared and how to revise](docs/direction.md).

```bash
npx product-demo init my-film
npx product-demo capture my-film
npx product-demo direct my-film --brief "Follow six tasks from the inbox into the week."
npx product-demo stills my-film
npx product-demo draft my-film
```

In the default Launch style, Astra compares three ways to show the change and designs an [animated illustration](docs/graphics.md) from the real product. This takes a separate model call. Read the concepts and lighting decisions in `out/direction.json`.

Your preview is `my-film/out/draft.mp4`. It has music and no voice yet. If a review finds a problem, Astra revises the edit and makes a new cut. It stops on approval or after three cuts. Check `out/draft.qc.json` and watch the selected draft before recording a voiceover.

Now make the finished film:

```bash
npx product-demo render my-film
```

It asks how you want the voiceover, then for your lines:

1. **ElevenLabs (recommended).** The best sound. It asks for your own API key, and does not save it.
2. **Your computer's built-in voice.** No key needed, but **the result may not be as good as ElevenLabs**. It works on macOS, and on Linux with `espeak-ng`.
3. **Your own recording.**
4. **No voiceover.**

A coding agent asks you the same question before it starts.

Your video is `my-film/out/film.mp4`. A pass needs at least 8 out of 10 in every category and no open issues. If every cut falls short, the strongest stays on disk. The command reports `REVISE` and exits with status 1. Look in the printed `history.json` for the timed notes on each attempt.

## Styles

Pick one with `npx product-demo init <dir> --style <name>`. Each comes with its own example film. They all take your colour and logo.

| | Style | Use it for | Length |
|---|---|---|---|
| <img src="docs/styles/images/pro-max.jpg" width="240" alt="A close view of the planner"> | [`pro-max`](docs/styles/pro-max.md) | A problem and its answer, told with whole screens and a number at the end | 12 to 45 seconds |
| <img src="docs/styles/images/launch.jpg" width="240" alt="A full week of scheduled tasks in the planner"> | [`launch`](docs/film-format.md), the default | Any feature. Direct custom graphics, shots, cuts and captions. | 10 to 45 seconds |
| <img src="docs/styles/images/signal.jpg" width="240" alt="An answer card beside a five-sided chart"> | [`signal`](docs/styles/signal.md) | A product that joins two sources and learns something | 30 seconds |
| <img src="docs/styles/images/pixel-ember.jpg" width="240" alt="Green pixel tiles opening on a planner"> | [`pixel-ember`](docs/styles/pixel-ember.md) | One press with one clear result | 12 seconds |

## Film your own app

It works with React, or anything else that runs in Chrome.

A coding agent can prepare your app for capture and use the packaged director. Tell it:

> Read `node_modules/@tread-labs/product-demo/skills/product-demo/SKILL.md` and make a launch film of our new search page.

The local package does not read your source. It copies the screens of your running app.

**To do it yourself:**

1. **Start your app** and use a test account. Read [the warning about captures](#check-what-you-captured) first.
2. **Make a project.** Run `npx product-demo init launch-film`, with `--style` if you want another style. Then delete `app/` and `logo.svg` from it. They belong to the example.
3. **Say what to copy.** In `capture.json`, replace `"app": "app"` with `"url": "http://localhost:3000"`. Then list the steps: go to a page, click, type, and lift the parts you want. See [docs/capture.md](docs/capture.md).
4. **Capture.** Run `npx product-demo capture launch-film`. Look at the pictures in `lifts/`.
5. **Set your brand.** Put your name, colour, logo, address and button text in `brand.json`. Without a logo, write `"logo": null`.
6. **Direct the edit.** Run `npx product-demo direct launch-film --brief "Show the search result"` with your own brief. For manual editing, change `film.json` to use your lifts and your words. If it has a `frames` line, delete it, since your film will have its own length. Each style has its own format: see the links under [Styles](#styles).
7. **Check it.** Run `npx product-demo lint launch-film`, then `npx product-demo stills launch-film`, and look at each picture. Repeat until they are right.
8. **Render it.** Run `npx product-demo draft launch-film` to check the motion, then add [a voiceover](#music-and-voice) and run `npx product-demo render launch-film`.

## The project folder

| File | What it is |
|---|---|
| `capture.json` | What to copy from your app |
| `film.json` | The style and the edit: what to show, and the words |
| `brand.json` | Your name, logo, colour, address and button text |
| `lifts/` | The copied parts. Made by `capture`. |
| `song.json`, `music/`, `film.before-song.json` | The song's measurements, the song, and your film before its cuts moved. Made by `song`, if you use it. |
| `out/` | The pictures and videos. Made by `stills`, `draft` and `render`. |

`init` writes a `.gitignore` that covers your saved login (`auth.json`), captures (`lifts/`, `lifts.tmp/`, `lifts.old/`) and exports (`out/`). To keep voice files, music and the backup edit out of Git, add `voice.json`, `voice/`, `music/`, `song.json` and `film.before-song.json` yourself. Include any original audio files you keep in the project.

## Commands

Put `npx` before each one, unless you installed Product Demo globally.

| Command | What it does |
|---|---|
| `product-demo init <dir>` | Copies an example into a new or empty folder. `--style <name>` picks which one. |
| `product-demo capture <dir>` | Runs `capture.json` and saves the lifts |
| `product-demo direct <dir>` | Writes a checked edit with Astra 6.3. Use `--brief` for the story or `--revise` for reviewer feedback. |
| `product-demo qc <dir>` | Reviews a rendered film. Use `--draft` for a draft or `--master` for a master. |
| `product-demo song <dir> --music <file>` | Cuts the film to a song. See [Music and voice](#music-and-voice). |
| `product-demo voice <dir>` | Records the lines in `voice.json` with your own ElevenLabs account, and asks for your key. `--built-in` uses your computer's voice and needs no key, but the result may not be as good. See [docs/music.md](docs/music.md#record-the-lines-with-elevenlabs). |
| `product-demo lint <dir>` | Checks `film.json` and `brand.json` against your lifts |
| `product-demo stills <dir>` | Saves one picture for each beat, in `out/stills/` |
| `product-demo draft <dir>` | Makes a quick preview without motion blur, `out/draft.mp4` |
| `product-demo render <dir>` | Makes the finished film, `out/film.mp4` at 1280 x 720, and `out/poster.png` |
| `product-demo --help` | Lists the commands |
| `product-demo --version` | Shows the version |

Use `--polish` to try automatic revisions on a manual edit. Use `--qc` for one review without revisions or `--offline` for a local export. Only `render` accepts `--master`. Both exports must pass for the same edit. See [automatic revisions and narration](docs/direction.md#review-and-revise).

| Option | What it does |
|---|---|
| `--music <file>` | Plays your music, in place of the song that comes with Product Demo. For a film that is not cut to a song. |
| `--voice <file>` | Adds your voiceover: one file, or a folder with one recording for each scene. Lines made by `product-demo voice` are used without it. |
| `--no-voice` | Makes the film without a voiceover. Without this, `render` asks for one, or stops where it cannot ask. |
| `--master` | Also makes `out/film-master.mp4` at 1920 x 1080 |

A command that fails prints `product-demo: <CODE>: <detail>` and exits with 1. [docs/errors.md](docs/errors.md) says what to do for each code.

## Music and voice

Every film gets music. Product Demo comes with 14 songs, and picks one for each project. You need no account for this.

Every finished film needs a voiceover too. `render` asks how to make one, unless you add `--no-voice`.

To cut the film to a song of your own, so its drop lands on the film's big moment:

```bash
npx product-demo song launch-film --music song.mp3
npx product-demo render launch-film --voice voice.mp3
```

`song` finds the beat, moves the cuts of a `launch` film onto it, and makes `out/song-preview.m4a` with a click on every beat. Listen to that first.

To only play your own song under the film, leave out `song` and use `render --music song.mp3`.

**You must have the right to use these files in your video.** Buying a song, or hearing it on a streaming service, does not by itself give you that right.

For a voiceover, use your own recordings, or let `product-demo voice` make them with your own ElevenLabs account. That sends the lines you wrote to ElevenLabs, and uses your credits. With no key, `product-demo voice --built-in` uses your computer's voice. The result may not be as good.

[docs/music.md](docs/music.md) has the rest.

## Check what you captured

**A capture copies whatever is on the screen.** That can be names, emails, account numbers, or anything else your app shows. It also copies text the page hides inside the part you picked, and some attributes of the page around it.

- Use a test account with made-up data.
- Look through `lifts/` before you share or commit it. Open each `ref@2x.png`, and search `markup.xhtml` for private words.
- If you sign in with a `storageState` file, treat that file like a password.

Capture steps really click and type in your app. Do not point them at live data you care about.

## Limits

- **Chrome only.** Capture and render both use it. Do both on the same machine: a different Chrome version or system stops with `LIFT_PLATFORM_MISMATCH`. Capture again to fix it.
- **One shape.** Every film is dark, landscape and 30 frames a second.
- **Lifts are still.** A lift is one moment of your page. Movement comes from the camera and from switching between lifts, not from your app's own animations.
- **Some things do not copy.** Content inside an `iframe` or a web component's shadow root is left out, and playing video becomes a still picture.
- **Captions use the Inter font.** You cannot choose another yet. Text that reads right to left, such as Arabic or Hebrew, can come out in the wrong order.
- **Render one film at a time.** Two at once can overload the machine. On an Apple M2 Max with 32 GB of memory, the 16.6-second example took 30 to 45 seconds to render, and a 30-second film just under a minute. A draft took 13 to 18 seconds. On a small Linux machine with 2 processor cores and 4 GB of memory, a 30-second film took 4 minutes. If you see `worker 2 stopped answering`, it recovers by itself. If a render stops with a timeout, close other heavy programs and run it again.
- **No flash check.** Product Demo does not test a film for flashing that can trigger seizures. Check bright, fast changes yourself, above all in `pixel-ember`, which fills the screen with your colour twice.
- **Listen before you share.** Automated checks cover the length, level and timing of the sound, not how it sounds. A song's beat can be measured wrong. Songs must have four beats in a bar.
- **Tested on macOS and Linux.** Windows has not been tried. There, a render that hangs or is stopped can leave Chrome running.

## Help

- [Capture reference and troubleshooting](docs/capture.md)
- [Music and voice](docs/music.md)
- [Error codes](docs/errors.md)
- Film format references and lint codes: [launch and brand.json](docs/film-format.md), [pro-max](docs/styles/pro-max.md), [signal](docs/styles/signal.md), [pixel-ember](docs/styles/pixel-ember.md)

To report a bug, [open an issue](https://github.com/tread-labs-public/product-demo/issues). Give the command, the message it printed, and your Node and Chrome versions. For a security problem, read [SECURITY.md](SECURITY.md) first.

## Licence

[MIT](LICENSE). Fonts and other work are listed in [THIRD_PARTY.md](THIRD_PARTY.md).

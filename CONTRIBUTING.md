# Contributing

Thanks for helping. Small, focused changes are the easiest to review.

## Set up

You need Node 20.14 or later, Google Chrome and ffmpeg.

```bash
git clone https://github.com/tread-labs-public/product-demo.git
cd product-demo
npm ci
npm test
node scripts/check-private.mjs
```

The tests and the private-word check must both pass before you open a pull request. `.github/workflows/test_package.yml` runs them on Ubuntu with Node 20.14 and Node 26.

The tests start Chrome many times. Do not run a film render, or a second copy of the tests, beside them: on a busy machine some will stop with a timeout.

## Try your copy in an app

```bash
npm pack
```

This makes a `.tgz` file. In the app's folder, run `npm install --save-dev <path to that file>`. Then follow the [README](README.md).

## Where things are

| Folder | What it holds |
|---|---|
| `cli.mjs` | The commands |
| `capture/` | Runs `capture.json` and copies parts of a page into lifts |
| `film/<style>.html` | The page that draws one style |
| `film/template/` | What the styles share. `styles.mjs` lists them. |
| `film/template/<style>/` | One style: its `film.json` rules, its lint and its drawing code |
| `music/` | The songs a film gets when it has none of its own |
| `render.mjs` | Turns the film page into a video |
| `examples/tasks/` | The example app and its `launch` film |
| `examples/tasks/styles/<style>/` | The files another style puts over it |
| `docs/` | The format references |
| `skills/product-demo/` | Instructions for coding agents |
| `scripts/` | Checks for this repository |

## Rules

- Do not add a runtime dependency without opening an issue first. There is one, `playwright-core`.
- `film.json` and `capture.json` are data. Nothing in them may be run as code.
- The film must draw the same picture for the same time, every run. Do not read the clock or use unseeded random numbers in `film/`.
- If you change a key in `film.json` or `capture.json`, change its reference in `docs/` too.
- Colour comes from the brand. Use `tint()` for a style's own shades, and never a fixed brand colour.
- Add a test for a bug you fix.
- Write in plain language with short sentences.

## Keep private things out

The check script looks for home folder paths, cloud account ids, email addresses, wallet addresses and common kinds of secret. It checks the working tree and every file the npm package would ship.

You can add your own words, such as a client name. Put them in a file named `.private-words` in this folder, one per line. Git ignores that file. You can also set them in `PRODUCT_DEMO_PRIVATE_WORDS`. The script never prints a match in full.

It cannot read text inside an image. Look at screenshots yourself.

## Media

Only add images, fonts and sounds that you made, or that may be shared under their licence. List them in [THIRD_PARTY.md](THIRD_PARTY.md).

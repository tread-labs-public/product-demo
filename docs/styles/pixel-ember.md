# The pixel-ember style

A short film about one press. A symbol builds out of glowing pixels. It opens your app, a pointer presses one control, and the camera shows what changed. Then the symbol fills the screen and turns into your logo.

Use it when one click, tap or switch says it all: a list folds away, a clock becomes a check, a rainy day moves. If your idea needs two presses, use another style.

Run these commands where you [installed Product Demo](../../README.md#quick-start). The example needs a new or empty `pixel-ember-film` folder.

```bash
npx product-demo init pixel-ember-film --style pixel-ember
npx product-demo capture pixel-ember-film
npx product-demo stills pixel-ember-film
npx product-demo render pixel-ember-film
```

- [What happens when](#what-happens-when)
- [What to capture](#what-to-capture)
- [film.json](#filmjson)
- [The symbol](#the-symbol)
- [brand.json](#brandjson)
- [Making it look good](#making-it-look-good)
- [Lint codes](#lint-codes)

## What happens when

Every film is 347 frames, 11.6 seconds, at 30 frames a second. You cannot change the timing, so there is nothing to tune.

| Seconds | What you see |
|---|---|
| 0 to 2 | The symbol builds, and the `hook` line lands word by word |
| 2.1 to 2.6 | Tiles of your colour cover the screen |
| 2.6 to 4.3 | The tiles open on your whole app. It holds for a second, then the camera moves in on the control. |
| 4.5 to 5.5 | Four corners mark the control, then the pointer comes in |
| 5.5 to 5.7 | The press. Your app changes when the pointer lets go. |
| 5.8 to 8.4 | The camera moves to the result and holds on it |
| 8.4 to 9.8 | Tiles cover the screen again, and the symbol finishes |
| 9.8 to 11.6 | Your logo, the `payoff` line and your address |

The film makes its own sounds, one for each thing that lands. The time to read the result is silent. A single voiceover can be at most 10.2 seconds long. [Music and voice](../music.md) says how to add both. The poster is the opening line, not your app.

## What to capture

Two lifts of the **whole screen**, one before the press and one after. This is different from the `launch` style, which uses single cards.

```json
{
  "app": "app",
  "viewport": [1280, 680],
  "steps": [
    { "goto": "/pixel-ember.html" },
    { "wait": { "role": "button", "name": "Dodge the rain" } },
    { "lift": "rain", "target": { "testid": "screen" }, "parts": { "dodge": { "role": "button", "name": "Dodge the rain" } } },
    { "click": { "role": "button", "name": "Dodge the rain" } },
    { "wait": { "role": "button", "name": "Dodged" } },
    { "lift": "dry", "target": { "testid": "screen" }, "parts": { "thursday": { "testid": "Thu" } } }
  ]
}
```

- **Target the element that fills the window**, with its header and menus. It is often `{ "css": "#root" }` or `{ "css": "#app" }`.
- **Both lifts must be the same size.** It must be at least 960 x 540, and 1.2 to 2.5 times as wide as it is tall. A viewport near 16:9 fills the frame best.
- **Name one part in each.** In the first lift, name the control itself, not the row around it. In the second, name the smallest thing that proves the change. The corners go round the words of a plain heading or paragraph, and round the whole box of a card.
- **Wait for the change** before the second lift.

The other steps and locators are in [capture.md](../capture.md).

## film.json

```json
{
  "style": "pixel-ember",
  "hook": "Rain on Friday.",
  "symbol": "check",
  "before": "rain",
  "action": "dodge",
  "after": "dry",
  "result": "thursday",
  "payoff": "Paint before it pours."
}
```

| Key | Needed | What it is |
|---|---|---|
| `style` | Yes | `"pixel-ember"` |
| `hook` | Yes | The opening line |
| `symbol` | Yes | One of the names below, or your own [picture](#the-symbol) |
| `before` | Yes | The lift of the screen before the press |
| `action` | Yes | The part of `before` the pointer presses |
| `after` | Yes | The lift of the screen after the press. It cannot be the same lift as `before`. |
| `result` | Yes | The part of `after` that shows the change |
| `payoff` | Yes | The closing line, under your logo |
| `soundtrack` | No | The song the film is cut to. `npx product-demo song` writes it. See [music.md](../music.md#soundtrack). |
| `lifts` | No | The folder of lifts. The default is `"lifts"`. |
| `id`, `brief` | No | A name (letters, digits, `_`, `-`) and a note to yourself. They do not change the film. |

`hook` and `payoff` are 1 to 8 words, 42 characters at most, with 24 at most in one word and single spaces between. A long line breaks in two and gets smaller to fit.

For a part captured with `"all": true`, use `"row.1"`, `"row.2"` and so on.

There are no keys for the camera, the timing or the sounds. Any other key is an error.

## The symbol

| Name | At the start | At the end |
|---|---|---|
| `grid` | Seven empty boxes and a plus | The boxes fill |
| `clock` | A clock whose hand goes round | The hand becomes a check |
| `fold` | A list grows, line by line | The list folds shut |
| `chart` | Five bars grow | The bars grow again |
| `plus`, `check`, `link`, `bolt` | The shape is drawn | The same shape |

Or draw your own. Give 5 to 17 rows of text, each 5 to 17 characters and all the same length. `X` is a lit pixel and `.` is an empty one.

```json
"symbol": [
  "......X......",
  "....XXXXX....",
  "..XXXXXXXXX..",
  ".XXXXXXXXXXX.",
  "XXXXXXXXXXXXX",
  "XXXXXXXXXXXXX",
  "X..XX.X.XX..X",
  "......X......",
  "......X......",
  "......X......",
  "......X..X...",
  "......X..X...",
  ".......XX...."
]
```

A thick, simple outline works best. With 14 rows or fewer it is shown at full size when it fills the screen. A taller one is shown at half that size.

## brand.json

It is the same file for every style. See [film-format.md](../film-format.md#brandjson). In this style:

- `accent` colours everything that glows. Lighter and darker shades are worked out from it. A very dark accent is shown lighter, so that it reads on black.
- `logo` appears on a dark screen, inside a box 728 wide and 200 high. With no logo, your `name` is set in type.
- `url` sits in a pill in your colour.
- `fine` is a small line under it.
- `button` is not shown, because this film ends on your address. The file still needs it.

## Making it look good

- **Start with the problem, end with the reward.** "Rain on Friday." then "Paint before it pours." Do not explain where to click.
- **Pick a symbol from the story,** not from your logo. It is on screen three times.
- **Two to four words a line** look best.
- **Choose a result people can read without help.** If it only makes sense with its heading, name the part that holds both.
- **Keep the control and the result apart from their neighbours.** The corners sit about 30 pixels of the 1920 wide frame outside the part, and can cover close text.
- **Make the text big in your app** before you capture, if you can. The camera moves in at most 4.3 times.
- **Hide what does not matter.** Close banners and chat bubbles before the first lift.
- **Think about flashes.** Your colour covers the whole screen twice, each time for about a second. Product Demo does not test for flashing that can trigger seizures. Check it yourself if your colour is very bright.

## Lint codes

Errors stop a render.

| Code | What to do |
|---|---|
| `VOCAB_GAP` | A key this style does not know. The message lists the ones it takes. |
| `SPEC_SCHEMA` | A value has the wrong type, or something is missing |
| `SPEC_COPY` | `hook` or `payoff` is too long, empty, or has extra spaces |
| `SPEC_STATES_IDENTICAL` | `before` and `after` name the same lift |
| `LIFTS_FAILED`, `LIFT_SURFACE` | A lift did not come out right. Capture again. |
| `SPEC_PART_MISSING` | There is no lift with that name |
| `SPEC_REGION_MISSING` | The lift has no such part |
| `SPEC_REGION_BOUNDS` | The part is cut off by the edge of the screen. Scroll to it before you lift, or use a larger viewport. |
| `EMBER_SCREEN` | The lift is not a whole screen |
| `SPEC_STATES_MISALIGNED` | The two lifts are not the same size |
| `EMBER_GLIDE` | The control is so big that the camera cannot move in on it. Name a smaller part. |
| `SONG_MISSING`, `SONG_RANGE` | The film and its song do not agree. See [music.md](../music.md#codes). |
| `EMBER_LOCK` | The four corners do not fit around the part. It is too thin or too small. |

Warnings do not.

| Code | What it means |
|---|---|
| `PHONE_LEGIBLE` | Some text in the part, or the control itself, is small on a phone |
| `ACCENT_DARK` | The accent is hard to see on black, so the film uses a lighter shade |

Errors in `brand.json` and missing lifts have the same codes as in [film-format.md](../film-format.md#lint-codes).

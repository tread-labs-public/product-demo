# The signal style

A story about two things that make a third. Two inputs from your app join into a glowing symbol. The symbol becomes a card that answers a question, proves it with a chart, and turns the answer into one instruction. The instruction lands back in your app.

Use it when your product combines two sources and learns something from them: two people and a shared week, sales and stock, a brief and a budget. If your feature is one press with one result, use another style.

Run these commands where you [installed Product Demo](../../README.md#quick-start). The example needs a new or empty `signal-film` folder.

```bash
npx product-demo init signal-film --style signal
npx product-demo capture signal-film
npx product-demo stills signal-film
npx product-demo render signal-film
```

- [What happens when](#what-happens-when)
- [What to capture](#what-to-capture)
- [film.json](#filmjson)
- [screens](#screens)
- [inputs](#inputs)
- [symbol](#symbol)
- [profile](#profile)
- [proof](#proof)
- [brand.json](#brandjson)
- [Making it look good](#making-it-look-good)
- [Lint codes](#lint-codes)

## What happens when

Every film is 900 frames, 30 seconds, at 30 frames a second. You cannot change the timing, so there is nothing to tune.

| Seconds | Scene | What you see |
|---|---|---|
| 0 to 2.7 | `hook` | Three pieces of a line land. A badge opens a gap in the first row. |
| 2.7 to 7.1 | `sources` | Your app opens. Two inputs lift off it and are typed out. The pointer presses the control. |
| 7.1 to 12.1 | `identity` | Both inputs stream into the symbol. It becomes the profile card. |
| 12.1 to 19.6 | `proof` | A question is typed and sent. The reply shows two figures, then a chart. The chart lands in your app. |
| 19.6 to 24.8 | `instruction` | The pointer picks an option. The instruction is typed and lands in the filled field, with a check. |
| 24.8 to 30 | `close` | The closing line, your logo, your call and your address |

The film makes its own sounds, one for each thing that lands, is typed or is pressed. The time to read is silent. A single voiceover can be at most 28.7 seconds long. [Music and voice](../music.md) says how to add both.

## What to capture

Four lifts of the **whole app window**, in the order a person sees them.

| Screen | What it shows | The part to name |
|---|---|---|
| `source` | The two inputs, filled in | The control that combines them, and each input |
| `profile` | The result | Its title. If you have them: the reply, the chart, and the lit tab or step |
| `choice` | The next step, with an option to pick | The option, and the lit tab or step |
| `draft` | The same page with the instruction filled in | The field that holds it |

```json
{
  "app": "app",
  "viewport": [1280, 720],
  "steps": [
    { "goto": "/signal.html" },
    { "wait": { "role": "button", "name": "Find the groove" } },
    {
      "lift": "people",
      "target": { "testid": "app" },
      "parts": {
        "maya": { "label": "Maya" },
        "theo": { "label": "Theo" },
        "find": { "role": "button", "name": "Find the groove" }
      }
    },
    { "click": { "role": "button", "name": "Find the groove" } },
    { "wait": { "testid": "radar" } },
    { "lift": "groove", "target": { "testid": "app" }, "parts": { "title": { "testid": "title" }, "radar": { "testid": "radar" } } }
  ]
}
```

The full file, with all four lifts, is in your project after `init`.

- **Target the element that fills the window.** It must be at least 960 x 540, and 1.2 to 2.5 times as wide as it is tall. A viewport near 16:9 fills the frame best.
- **Keep the window small.** 1280 x 720 gives larger text than 1920 x 1080.
- **Name the control itself,** not the row around it. The camera moves in on it.
- **Each part must be fully inside the window.** Scroll to it before you lift.
- **Fill the field with the exact instruction** in `film.json`. Then the film's own words turn into the app's, in place.

The other steps and locators are in [capture.md](../capture.md).

## film.json

This is the example film, without its `id` and `brief`.

```json
{
  "style": "signal",
  "screens": {
    "source": { "lift": "people", "part": "find" },
    "profile": { "lift": "groove", "part": "title", "reply": "reply", "graph": "radar", "step": "step" },
    "choice": { "lift": "rules", "part": "wednesday", "step": "step" },
    "draft": { "lift": "rules-filled", "part": "field" }
  },
  "hook": ["Every", "pair", "has a groove."],
  "identity": "Maya + Theo",
  "inputs": [
    { "label": "Maya", "value": "7 sharp", "part": "maya", "icon": "sun" },
    { "label": "Theo", "value": "11-ish", "part": "theo", "icon": "moon" }
  ],
  "link": ["One early bird.", "One night owl."],
  "symbol": "fingerprint",
  "profile": {
    "label": "Your groove",
    "title": "Early bird, night owl",
    "description": "You share 30 hours a week. Wednesday has the most.",
    "claim": ["See when", "you click."]
  },
  "question": "When do we click?",
  "answer": "Wednesday. Theo is early, and Maya still has cake.",
  "proof": { "kind": "radar", "labels": ["Mon", "Tue", "Wed", "Thu", "Fri"], "values": [5, 6, 8, 7, 4], "unit": "h", "max": 10 },
  "insight": ["Wednesday is", "your day."],
  "instruction": "Meet on Wednesdays only",
  "instructionLabel": "Make a rule",
  "edit": ["Four days", "of quiet."],
  "status": "Rule ready",
  "close": ["Find", "your groove."]
}
```

Limits are in characters, spaces included. Where a key takes a list of lines, each line has its own limit. The last line is in your colour.

| Key | Needed | Limit | What it is |
|---|---|---|---|
| `style` | Yes | | `"signal"` |
| `screens` | Yes | | [Which lift is which screen](#screens) |
| `hook` | Yes | 16, 16, 28 | Three pieces of one line. The first two share a row, and the badge lands between them. |
| `identity` | Yes | 16 | A short name for the pair, on the card and over the reply |
| `inputs` | Yes | | The [two inputs](#inputs) |
| `link` | Yes | 20, 20 | The line beside the two inputs |
| `symbol` | Yes | | The [shape](#symbol) the inputs become |
| `profile` | Yes | | The [card](#profile) |
| `question` | Yes | 48 | What a person would ask. It is typed out. |
| `answer` | Yes | 96 | The reply |
| `proof` | Yes | | The [chart](#proof) |
| `insight` | Yes | 20, 20 | The line under the reply |
| `instruction` | Yes | 50 | The instruction, typed out |
| `instructionLabel` | Yes | 27 | The small heading over it |
| `edit` | Yes | 20, 20 | The line beside the instruction |
| `status` | Yes | 24 | The words by the check, such as `"Saved"` |
| `close` | Yes | 20, 20 | Two halves of the closing line. The badges and the symbol land between them. |
| `soundtrack` | No | | The song the film is cut to. `npx product-demo song` writes it. See [music.md](../music.md#soundtrack). |
| `lifts` | No | | The folder of lifts. The default is `"lifts"`. |
| `id`, `brief` | No | | A name (letters, digits, `_`, `-`) and a note to yourself. They do not change the film. |

Text is one line, with no spaces at the start or the end. Any other key is an error.

## screens

Each of the four takes `lift` and `part`, as in the table [above](#what-to-capture). Two take more.

| Key | On | What it is |
|---|---|---|
| `reply` | `profile` | The part that holds the answer. The film's card flies into it. The default is `part`. |
| `graph` | `profile` | The part that holds the chart. The film's chart flies onto it. Without it, the chart fades. |
| `step` | `profile` and `choice` | The lit tab or step. Name it on both, and a light slides from one to the other. |

For a part captured with `"all": true`, use `"row.1"`, `"row.2"` and so on.

## inputs

A list of exactly two.

| Key | Needed | Limit | What it is |
|---|---|---|---|
| `label` | Yes | 16 | Its name |
| `value` | Yes | 23 | What it holds. It is typed out. |
| `part` | Yes | | The part of the `source` lift it lifts off |
| `icon` | No | | `calendar`, `chat`, `clock`, `file`, `link`, `moon`, `person` or `sun`. With none, the badge shows the first letter of the label. |

The second input's badge is also the one in the opening line.

## symbol

| Name | Good for |
|---|---|
| `fingerprint` | A person, a taste, a style |
| `stack` | Layers, a plan, a list in order |
| `network` | Links, a team, sources around one centre |

## profile

| Key | Needed | Limit | What it is |
|---|---|---|---|
| `label` | Yes | 27 | The small heading beside the symbol |
| `title` | Yes | 24 | The result, in a few words |
| `description` | Yes | 78 | One or two short sentences |
| `chips` | No | 2 to 4 of 10 | Short words along the bottom. The card is on screen for about a second, so leave them out unless they matter. |
| `claim` | Yes | 16, 16 | The line beside the card |

## proof

| Kind | Labels | Values | What it draws |
|---|---|---|---|
| `radar` | 3 to 6, at most 13 characters | One for each label, 0 to `max` | A web with a figure at each corner. The two highest are also bars under the reply. |
| `ratio` | 2, at most 9 characters | Two, both above 0 | A dial that counts to the second divided by the first, such as 4.5 times |
| `path` | 2 to 5, at most 20 characters | None | Steps on a line, and a lit dot on the last |

`unit` is up to 4 characters after each figure, for `radar` and `ratio`. `max` is the end of the radar's scale, and the default is 100. In a ratio, the second value must be 0.01 to 999 times the first.

For the chart to land on your app's own, use a radar whose labels, values and `max` match it.

## brand.json

It is the same file for every style. See [film-format.md](../film-format.md#brandjson). In this style:

- `accent` colours the symbol, the glow, the chart and the key words. Lighter and darker shades are worked out from it.
- `logo` appears on a dark screen. With no logo, your `name` is set in type.
- `button` and `url` sit side by side under the logo.
- `fine` is a small line at the bottom.

The check is always green, because green means done. The second input is always silver.

## Making it look good

- **Make the third thing a surprise.** Two inputs people know, one result they did not expect.
- **Tell it as a story.** Name two people or two things, and give them a small problem.
- **Two or three words a line.** The limits are the most that fits, not a target.
- **Say what the app says.** The values, the answer, the figures and the instruction should read the same in both.
- **A dark app looks best.** The film is dark and the app is behind most of it. A light app works too. It is dimmed more when words are over it.
- **Keep the app calm behind the lines.** Bright blocks on the right side of a screen shine through the words there.
- **Ask a question a person would ask.** Keep the answer to two short sentences.
- **Check it at phone size.** Shrink a still to 400 pixels wide. If you cannot read what matters, name a tighter part.

## Lint codes

Errors stop a render.

| Code | What to do |
|---|---|
| `VOCAB_GAP` | A key or a word this style does not know. The message lists what it takes. |
| `SPEC_SCHEMA` | A value has the wrong type or is too long, or something is missing |
| `SPEC_PART_MISSING` | There is no lift with that name |
| `SPEC_REGION_MISSING` | The lift has no such part, or the part is cut off by the edge of the window |
| `SCREEN_SHAPE` | The lift is not a whole app window |
| `LIFTS_FAILED`, `LIFT_SURFACE` | A lift did not come out right. Capture again. |
| `SONG_MISSING`, `SONG_RANGE` | The film and its song do not agree. See [music.md](../music.md#codes). |
| `ACCENT_DARK` | The brand colour cannot be seen on black. Use a brighter one. |

Warnings do not.

| Code | What it means |
|---|---|
| `ACCENT_DARK` | The brand colour is hard to see on black |
| `PHONE_LEGIBLE` | The text of a part the pointer presses is small on a phone |
| `APP_DIFFERS` | The film says something the app's own part does not |

Errors in `brand.json` and missing lifts have the same codes as in [film-format.md](../film-format.md#lint-codes).

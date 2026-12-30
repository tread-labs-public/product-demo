# The pro-max style

A calm, dark film about one problem and its answer. It shows whole screens of your app. The camera moves in on one part at a time, with a short caption beside or above it. A card then proves the result with numbers, and the film ends on your brand.

Use it when your screens tell the story and you have a number, or a short list of steps, to end on. Use the `launch` style when you want to set each card, cut and light yourself.

Run these commands where you [installed Product Demo](../../README.md#quick-start). The example needs a new or empty `pro-max-film` folder.

```bash
npx product-demo init pro-max-film --style pro-max
npx product-demo capture pro-max-film
npx product-demo stills pro-max-film
npx product-demo render pro-max-film
```

- [What to capture](#what-to-capture)
- [A small film](#a-small-film)
- [Top level](#top-level)
- [steps](#steps)
- [proof](#proof)
- [Goals and length](#goals-and-length)
- [Making it look good](#making-it-look-good)
- [Lint codes](#lint-codes)

## What to capture

Each lift is a **whole desktop screen**: at least 960 x 540, and 1.2 to 2.5 times as wide as it is high. A viewport of `[1440, 810]` fills the frame exactly.

- Lift the element that holds the whole app, not `<body>`. If there is none, wrap your app in one.
- Name the parts the film will rest on: a list, a button, a total.
- Take one lift before the change and one after it.
- Give a part the same name in both lifts when it is in the same place. The camera then keeps its place across the cut.

```json
{
  "app": "app",
  "viewport": [1440, 810],
  "steps": [
    { "goto": "/pro-max.html" },
    { "lift": "before", "target": { "testid": "app" }, "parts": { "plan": { "role": "button", "name": "Plan my week" } } },
    { "click": { "role": "button", "name": "Plan my week" } },
    { "wait": { "text": "Nothing left to plan." } },
    {
      "lift": "after",
      "target": { "testid": "app" },
      "parts": { "plan": { "role": "button", "name": "Planned" }, "lanes": { "testid": "lanes" }, "stone": { "css": ".fresh", "all": true }, "load": { "testid": "load" } }
    }
  ]
}
```

[capture.md](../capture.md) has every key.

## A small film

```json
{
  "style": "pro-max",
  "goal": "launch",
  "title": ["Six loose", "ends."],
  "steps": [
    { "lift": "before", "part": "plan", "action": "press", "caption": ["Pull one", "string."] },
    { "lift": "after", "part": "lanes", "action": "reveal", "caption": ["Each finds", "its day."], "layers": ["stone.1", "stone.2"] },
    { "lift": "after", "part": "load", "action": "inspect", "caption": ["24 hours,", "all in place."] }
  ],
  "proof": {
    "kind": "allocation",
    "label": "Planned this week",
    "unit": "h",
    "items": [{ "label": "Early week", "value": 11 }, { "label": "Late week", "value": 13 }],
    "caption": ["No day goes", "over six."]
  },
  "close": ["All tied", "up."]
}
```

You write what each step means. The style sets the timing, the camera, the type and the sound, so there are no keys for them.

## Top level

| Key | Value |
|---|---|
| `style` | `"pro-max"` |
| `goal` | `"launch"`, `"walkthrough"`, `"explainer"` or `"recap"`. It sets the [pace](#goals-and-length). |
| `title` | Two phrases, 1 to 22 characters each. Name the problem. |
| `steps` | 1 to 5 [steps](#steps) |
| `proof` | The [proof](#proof) |
| `close` | Two phrases, 1 to 22 characters each. Name the payoff. |
| `soundtrack` | Optional. The song the film is cut to. `npx product-demo song` writes it. See [music.md](../music.md#soundtrack). |
| `id` | Optional. Letters, digits, `_` and `-`. |
| `brief` | Optional. A note to yourself. The film does not show it. |
| `lifts` | Optional. The folder of the lifts inside the project. `"lifts"` if you leave it out. |

The first phrase is white and the second uses your brand colour. Your logo, or your name, and your address come from `brand.json`. This style does not use `button` or `fine`.

## steps

| Key | Value |
|---|---|
| `lift` | The name of a lift |
| `part` | The part the camera rests on, such as `"plan"` or `"row.2"` |
| `action` | `"press"`: a pointer comes in and clicks the part. `"inspect"`: a calm look. `"reveal"`: something new, with a white light. |
| `caption` | Two phrases, 1 to 19 characters each |
| `layers` | Optional. Up to 8 other parts that rise into place one after the other. After the first step, they wait for the camera to arrive. |
| `highlight` | Optional on a reveal. Name one smaller part inside the revealed area. A still outline marks the part once it lands. |
| `hold` | Optional. Add up to 90 frames of rest. An inspection can also use −15 to −1 to trim a short beat. 30 frames are one second. |

The first step shows the whole screen for one second before the camera moves in. A press centres the control below a single line of text. A reveal uses the same layout when the part is more than 1.3 times as wide as it is tall. Other shots put the two phrases on separate lines beside the part.

For a wide reveal, set `hold` to 24 frames or more to give the viewer a closer look. When the shot has enough time, the caption clears and the camera moves in on the result. The next shot starts from that closer view if it shares the screen or target.

In the Tasklorn example, `task.5` on the `before` screen selects the booking for the string band. After the press, `stone.1` shows the same booking on Monday. Use `row.1` for the entire Monday row on either screen, or `lanes` for the full week on `after`.

A lift that was saved as a flat image can be inspected or revealed. It cannot be pressed, and it has no `layers`.

## proof

The opening graphic uses your proof data. An allocation divides a dial into shares. A comparison draws bars, a trend draws a line and a sequence shows one marker per step. The proof card shows the details near the end.

| Key | Value |
|---|---|
| `kind` | One of the four kinds below |
| `label` | What the numbers are, 1 to 27 characters |
| `items` | 2 to 5 items, each with a `label` of 1 to 16 characters |
| `caption` | Two phrases, 1 to 19 characters each |
| `unit` | Optional. `"%"`, one currency sign such as `"$"`, or a word of up to 7 letters such as `"h"`. A sequence has none. |

| Kind | Shows | Each item has |
|---|---|---|
| `allocation` | A total, and how it is shared out | `value`: 0 or more. The film adds up the total. With `"%"`, the items must add up to 100. |
| `comparison` | Bars side by side, against the largest. With `"%"`, against 100. | `value`: 0 or more |
| `trend` | A line through the values. The last one is shown large. | `value`: any number |
| `sequence` | Numbered steps. The last one is in your brand colour. | `detail`: 1 to 20 characters |

A value can be up to a billion. The film writes it as `$19,800`, `24 h` or `62%`.

If the last step's part shows the total of an `allocation` in the same words, that number moves out of your app and into the card.

## Goals and length

| Goal | Title | Each step | Proof | Close | Three steps |
|---|---|---|---|---|---|
| `launch` | 1.9 s | 3.1 s | 3.7 s | 2.7 s | 18.6 s |
| `walkthrough` | 2.2 s | 4.0 s | 4.3 s | 2.8 s | 22.3 s |
| `explainer` | 2.3 s | 3.7 s | 5.3 s | 3.1 s | 22.8 s |
| `recap` | 1.8 s | 3.0 s | 5.6 s | 2.5 s | 19.9 s |

The first step is one second longer. `hold` adds to its own step. With a `soundtrack`, every scene ends on a beat, so the lengths change. A slow song can add several seconds.

## Making it look good

- **Tell it in three beats.** A problem, a turn, a payoff. The title names the problem, a press is the turn, and the proof is the payoff.
- **Keep one idea.** A small joke can run through the lines: loose ends, one string, all tied up.
- **Use three or four steps.** Two to four words a line are enough.
- **Name small parts.** The camera gets closer to a small part, and its text gets larger. A whole page as a part looks far away.
- **Keep the parts apart.** A move from the left of the screen to the right reads better than a shuffle on one side.
- **End on the number.** Make the last step the total, then use an `allocation` with the same total.
- **Keep numbers true.** The same figure must read the same in your app, the captions and the card.
- **A dark screen suits it best.** A light app works too. The film dims all but the part in focus.
- **Pick a clear brand colour.** It carries the second phrase of every caption on near black.

## Lint codes

| Code | What to do |
|---|---|
| `SPEC_SCHEMA` | A key is unknown, missing or has the wrong value |
| `SPEC_COPY` | A line is empty or too long, or there are not two of them |
| `LIFTS_FAILED` | The last capture had failures. Capture again. |
| `SPEC_PART_MISSING` | There is no lift with that name |
| `SPEC_REGION_MISSING` | The lift has no such part, or the part is not fully on the screen |
| `PRO_MAX_VIEWPORT` | Lift the whole desktop screen |
| `PRO_MAX_DOM` | The lift is a flat image. Inspect or reveal it, without `layers`. |
| `PRO_MAX_PROOF` | A label, a unit or a number of the proof does not fit its kind |
| `PRO_MAX_FRAMING` | The part does not fit in the frame. Name another part. |
| `SONG_MISSING`, `SONG_RANGE` | The film and its song do not agree. See [music.md](../music.md#codes). |
| `ACCENT_DARK` | The brand colour cannot be seen on black. Use a brighter one. |

These are warnings. They do not stop a render.

| Code | What it means |
|---|---|
| `ACCENT_DARK` | The brand colour is hard to see on black |
| `PRO_MAX_CONTROL_SIZE` | The text of the pressed part is small on a phone. Name a smaller part around the button. |
| `PRO_MAX_WIDE` | The part is so large that the camera backs away. Name a smaller part. |

`npx product-demo lint pro-max-film` also checks for `BRAND_SCHEMA`, `BRAND_LOGO`, `LIFTS_MISSING` and `STYLE_UNKNOWN` errors.

# film.json and brand.json

`film.json` is the edit: which lifts to show, how they move, what the captions say, and when. `brand.json` holds your name, logo and colour. Both are data. Product Demo checks every key and refuses one it does not know, so a typing mistake never passes in silence.

This page covers `brand.json`, and `film.json` in the `launch` style. The other styles have their own pages: [pro-max](styles/pro-max.md), [signal](styles/signal.md) and [pixel-ember](styles/pixel-ember.md).

The best way to start is to change a film that works: `product-demo init my-film` gives you the example.

- [How a film is built](#how-a-film-is-built)
- [Values](#values)
- [Top level](#top-level)
- [bookends](#bookends)
- [captions](#captions)
- [shots](#shots)
- [pacing](#pacing)
- [layout](#layout)
- [reveal](#reveal)
- [focus](#focus)
- [motion](#motion)
- [type](#type)
- [background](#background)
- [brand.json](#brandjson)
- [Making it look good](#making-it-look-good)
- [Lint codes](#lint-codes)

## How a film is built

A film plays a title, then your shots in order, then an end card. Captions run over the shots. The default example uses a dark background with a hint of grain.

- The frame is 1920 x 1080 **stage pixels**. `[0, 0]` is the top left. The finished video is scaled to 1280 x 720, or kept at full size with `--master`.
- A film runs 10 to 45 seconds, at 30 frames a second. Aim for under 35 seconds.
- Sound effects come from the film itself: clicks, cuts, landings, swaps and counting numbers. You do not list them.

There are three clocks, all in seconds:

| Clock | Used by | 0 is |
|---|---|---|
| Shot clock | Everything inside a shot, the title or the end card, and `hit.at` | The first frame of that shot |
| Caption clock | `captions` | The first frame of the first shot. The title is not counted. |
| Film clock | The lint report's times and the names of the stills | The first frame of the film |

## Values

**Span:** `[at, dur]`. Starts at `at` and lasts `dur` seconds.

**Screen box:** `[x, y, w, h]` in stage pixels.

**Region:** a place on a lift. It is one of:

- `"plan"`: a part you named in `capture.json`. For a part with `"all": true`, use `"row.1"`, `"row.2"` and so on.
- `{ "part": "note", "text": "two days" }`: some words inside a part. They must appear there exactly once. Words typed into a field stand for the whole field.
- `{ "x": 0, "y": 0, "w": 640, "h": 332 }`: a box in the lift's own CSS pixels.
- `null`: the whole lift, where allowed. This is the whole lift even in a shot with a `crop`, so there name the same region as the crop.

A shot's `region` replaces the film's whole. The two are not mixed.

Prefer part names. They still fit after you capture again. The cursor's target, a dive's target and a light must use one of the first two forms.

**Ease:** how a move speeds up and slows down.

| Ease | Feel |
|---|---|
| `"bezier(x1,y1,x2,y2)"` | The same as CSS `cubic-bezier`. `x1` and `x2` are 0 to 1. |
| `"ae(out,in)"` | Slow start and slow end, in percent, such as `ae(40,80)` |
| `"spring(b)"` | A spring. `b` is the bounce, 0 to 1: 0 is none, 0.5 is a lot. |
| `"expoOut"` | Fast, then a long slow end. Good for arriving. |
| `"expoIn"` | Slow, then very fast. Good for leaving. |
| `"sineInOut"`, `"easyEase"` | Gentle at both ends |
| `"linear"` | Even speed. Lint refuses it for anything the eye follows. |

## Top level

| Key | Needed | What it is |
|---|---|---|
| `style` | Yes | `"launch"`. This page is about that style. The others have their own keys. |
| `hit` | Yes | `{ "shot", "at" }`. The film's big moment, on that shot's clock. It gets the largest sound, and it is the poster picture. |
| `bookends` | Yes | The [title and end card](#bookends) |
| `shots` | Yes | The [shots](#shots), in playing order |
| `motion`, `layout`, `type`, `background` | Yes | Settings for the whole film, described below |
| `reveal`, `focus` | No | More settings for the whole film |
| `captions` | No | The [captions](#captions) |
| `soundtrack` | No | The song the film is cut to. `product-demo song` writes it. See [music.md](music.md#soundtrack). |
| `lifts` | No | The folder of lifts. The default is `"lifts"`. |
| `id`, `brief` | No | A name (letters, digits, `_`, `-`) and a note to yourself. They do not change the film. |
| `fps`, `frames` | No | `fps` can only be 30. If you give `frames`, lint checks it against the real length. |

`motion`, `layout`, `reveal`, `focus` and `type` can also be set inside a shot. The shot's own values win. Lists are replaced whole.

## bookends

### bookends.title

For an original animated illustration, add a [graphic](graphics.md) to an assemble title or any body shot. Keep the real app visible during the demonstration.

The assemble title stages the headline among real components. They settle into their exact positions on the first screen. Start with a level view of the full interface. The older sunrise title uses a rising horizon.

```json
{ "style": "assemble", "D": 3.25, "overlap": 0.75, "text": "Six loose tasks.", "accent": "loose", "parts": ["task.1", "task.2"] }
```

| Key | Needed | Default | What it is |
|---|---|---|---|
| `style` | Yes | | `"assemble"` or `"sunrise"` |
| `parts` | No | | For assemble, up to six distinct named parts from the first shot’s start lift. Use separate items without nesting. |
| `D` | Yes | | Length in seconds |
| `text` | Yes | | One line |
| `accent` | Yes | | The word to colour. It must be in the line exactly once. |
| `overlap` | No | 0.7 | How long the first shot and the title share the frame. More than 0. |
| `size`, `y`, `tracking` | No | 152, 540, −0.056 | Text size, centre height and letter spacing. Sunrise uses 152, 480, −0.035. A long title shrinks to fit. |
| `rise` | No | `[0, 0.78]` for assemble, `[0, 1.4]` for sunrise | The entrance can shorten to leave time to read. Assemble caps the duration at 0.78 seconds. |
| `out` | No | The final `overlap` seconds | When the title leaves and the components settle into the first screen |
| `wipeEase` | No | `expoIn` for assemble, `bezier(0.5,0,0.85,0.625)` for sunrise | The title’s exit curve |
| `dimFrom`, `dim` | No | 0, 0 for assemble, 0.62, 0.5 for sunrise | How dark the background is before and after the rise |
| `from`, `to` | No | 1092, 850 | Sunrise only. Height of the horizon before and after it rises. |
| `unlit` | No | 0.17 | Sunrise only. How visible the unlit title is. |

### bookends.end

A short signature holds the logo and any fine print. To carry proof from the last screen, add `"proof": {"text":"Six jobs planned", "accent":"Six", "from":"total"}`. Use your measured result and a named part from the last shot's end lift. An icon gets the product name beside it. A wide wordmark stands alone. For a real destination, use 4.2 seconds or more to show the button and address too. The words and the logo come from [brand.json](#brandjson).

```json
{ "style": "signature", "D": 2.4 }
```

| Key | Needed | Default | What it is |
|---|---|---|---|
| `style` | Yes | | `"signature"` or `"horizon"` |
| `D` | Yes | | Length in seconds. Signature takes 2–5. Horizon takes 4.2–5. |
| `proof` | No | | Short signature only. One verified result in `text` (up to 30 characters), one exact `accent` and optional source part `from`. The logo centers at 420 by default. Keep `logoY` between 180 and 570. |
| `graphic` | No | | A short signature can bring back an [illustration](graphics.md) behind the brand. Keep the last second still. |
| `logoY`, `logoW` | No | 540, 770 for a short signature | Centre height and box width. A longer signature uses 378, 770. Horizon uses 330, 620. All logo boxes are 200 high. |
| `logo` | No | `[0.14, 0.77]` for a short signature, `[0.3, 0.7]` otherwise | The logo arrives |
| `dim` | No | 0 | How dark the background is |
| `overlap` | No | 0 | Nothing follows the end card. |

The remaining keys apply to cards lasting at least 4.2 seconds.

| Key | Default | What it is |
|---|---|---|
| `buttonY`, `buttonSize` | 586, 54 for signature, 520, 54 for horizon | Centre height of the button and its text size |
| `urlY`, `urlSize` | 755, 52 for signature, 668, 52 for horizon | Centre height of the address and its text size |
| `rise` | `[0, 1.2]` | The logo or horizon rises |
| `buttonIn` | `[1.1, 0.35]` | The button arrives |
| `glide`, `click` | `[1.5, 0.5]`, 2.05 | The cursor’s move and click |
| `pointerFrom` | `[1500, 1010]` | Where the cursor starts |
| `urlType` | `[2.4, 1.2]` | The address types on. It is faster on a card shorter than 4.6 seconds. |
| `from`, `to` | 1090, 820 | Horizon only. Height of the horizon before and after it rises. |

Both bookends supply their own `beats`. You can override them.

## captions

A list. Each caption is one or more short lines in the Inter font.

```json
{ "text": "Every task finds a day.", "accent": "day", "in": [3.4, 0.35], "out": [8.7, 0.18], "style": { "entrance": "mask" } }
```

| Key | Needed | What it is |
|---|---|---|
| `text` | Yes | The words. `\n` starts a new line. A line slightly too wide for the frame is made smaller. If it would be too small to read, `stills` stops with `CAPTION_WIDE`. |
| `accent` | Yes | The word to colour. It must be in every line exactly once. A closing period or comma does not matter. |
| `in`, `out` | Yes | Spans on the caption clock |
| `style` | No | Any key of [type.headline](#type), for this caption only |
| `at` | No | `[x, y]`, the centre. The default is `layout.text.headline`, then `[960, 150]`. |

A caption may stay on screen across a cut. That often reads better than one caption for each shot.

## shots

An object. Each key is the shot's name, and the order of the keys is the order they play. A name may hold letters, digits, `_` and `-`. It cannot be `title` or `end`, or digits alone.

| Key | Needed | What it is |
|---|---|---|
| `start`, `end` | Yes | The lift it opens on and the lift it ends on. Use the same name twice if nothing changes. Two different lifts must be the same size. |
| `D` | Yes | Length in seconds |
| `overlap` | No | How long the next shot plays before this one ends. The default is 0. |
| `regions` | No | `row`: the area that changes in the reveal. `value`: the part that pops, racks or rolls. |
| `roll` | For a roll | `{ "from": "10.5", "to": "24.0" }`. Only the digits may differ. The part's text in your app must be one of the two, on one line and in one size. |
| `read` | No | `{ "px", "what" }`. The size, in the lift's CSS pixels, of the text that matters here. For your notes and the size check. |
| `pacing` | No | [When things happen](#pacing) |
| `layout`, `motion`, `reveal`, `focus`, `type` | No | Changes to the film's settings, for this shot |
| `omit` | No | `true` leaves the shot out |

## pacing

Everything here is on the shot clock. Every time must fall inside the shot, from 0 to its `D`. `null` or a missing key means the move does not happen.

| Key | What it is |
|---|---|
| `ui` | `{ "in", "out" }`. Spans for the card arriving and leaving. |
| `focus`, `unfocus` | Spans for the camera moving in to `layout.focus` and back out to `layout.establish` |
| `reveal` | Span for the change from the start lift to the end lift |
| `marks` | `{ "in", "out" }`. Spans for the brackets. |
| `beats` | A list of `{ "name", "at", "eye" }`. Each beat is one picture from `product-demo stills`, so `at` must be inside the shot. `eye` says what a viewer should see there. |

Add a beat at every moment that matters. It is how you check the film.

## layout

How the card is framed, how it arrives and leaves, and what happens on it.

### Framing and camera

| Key | Default | What it is |
|---|---|---|
| `establish` | Needed | `{ "region", "box", "fit", "creep", "scrim" }`. The opening view. The camera places the region in the screen box. |
| `focus` | Needed | `{ "region", "box", "fit", "creep" }`. The close view. Brackets, ticks and the veil use this region too. |
| `moves` | None | A list of camera moves, for a shot that shows several things in turn. See below. |
| `crop` | `null` | The region of the lift that becomes the card |
| `perspective` | 1400 | Strength of the 3D view. Smaller is stronger. |

`fit` is `"contain"`, which fits the whole region in the box and is the default, or `"width"`, which matches the width only. `creep` is a slow push during a hold. 0.03 is 3 %.

`establish` and `focus` need a `box` in every shot. You can set it in the film's own `layout`.

Each item in `moves`:

| Key | Needed | What it is |
|---|---|---|
| `at`, `dur` | Yes | When it starts and how long it takes |
| `to` | Yes | `{ "region", "box", "fit" }`, the view it goes to |
| `ease` | No | The default is `motion.camera` |
| `tilt` | No | The card's angle there. The default is to keep the last one. |
| `creep` | No | A slow push until the next move |
| `scrim` | No | How dark the band behind the caption is, 0 to 1 |
| `role` | No | `"primary"`, `"secondary"` or `"ambient"`. How much it asks of the eye, for lint. |
| `antic` | No | `[amount, share]`, a small move the other way first |

List the moves in order. Each must end before the next starts. With `moves`, leave out `pacing.focus` and `pacing.unfocus`.

### Arriving and leaving

`entrance` and `exit` name the move. `pacing.ui` says when.

| Name | Arriving | Leaving | Its own keys |
|---|---|---|---|
| `rise` | Comes up from below | Goes up | `travel`, `exitTravel` |
| `drop` | Falls from above | Falls away | `travel`, `exitTravel`, `bounce`, `squash` |
| `depth` | Comes forward, turning | Goes back, turning | `depthFrom`, `depthTurn`, `depthTo`, `depthTurnOut`, `depthShift` |
| `whip` | Fast pan from the right | Fast pan to the left | `whipDist` |
| `emerge` | The camera pulls the shot forward | Not available | `emergeFrom`, `emergeAt` |
| `dive` | Not available | The camera flies into a part | `diveTo` (needed), `diveZoom` |
| `hop` | Not available | Crouches, then jumps up | `crouch`, `exitTravel` |
| `cut` | No move | No move | |

The default entrance is `rise`. The default exit is the same as the entrance.

| Key | Default | What it is |
|---|---|---|
| `travel`, `exitTravel` | 300, same as `travel` | Distance, in CSS pixels of the lift |
| `enterFade` | `true` | Fades in on a rise or a drop |
| `bounce` | `false` | A spring's overshoot turns into a bounce on the floor |
| `squash`, `stretch` | 0 | How much the card flattens on landing, and stretches at speed |
| `depthFrom`, `depthTo` | 0.84, 0.88 | Scale it comes from and goes to |
| `depthTurn`, `depthTurnOut` | -12, 8 | Turn in degrees |
| `depthShift` | 0 | Sideways move |
| `depthBlur` | 0 | Blur while it arrives and leaves, in stage pixels. Works with every entrance and exit. |
| `whipDist` | 2400 | Distance in stage pixels. Use the same number on both sides of a cut. |
| `emergeFrom`, `emergeAt` | 0.3, `[960, 540]` | Starting scale, and the point it grows from |
| `diveTo`, `diveZoom` | None, 8 | The part to fly into, and how far to zoom |
| `crouch` | 0.6 | How deep a hop crouches. It needs `motion.anticipate.uiOut`. |

### The card

| Key | Default | What it is |
|---|---|---|
| `radius` | 0 | Corner radius. Match your card's CSS `border-radius`. |
| `shadow` | None | A CSS `box-shadow` |
| `shadowLag`, `shadowAlpha` | 0, 1 | How far the shadow trails the card in seconds, and its strength |
| `tilt`, `tiltFocus` | `[0, 0, 0]` | Angle `[up-down, left-right, roll]` in degrees, at rest and when the camera is in |
| `tiltLag`, `tiltEase` | None, `motion.camera` | The tilt follows the camera this many seconds late, on this ease |
| `tiltSettle` | `true` | `false` keeps `tilt` for the whole shot |
| `origin` | `"center"` | `"center"` or `"bottom"`: the point it scales about |
| `floor` | None | `{ "w", "color", "gap", "line", "contact" }`. A line under the card with a soft contact shadow. `w` and `color` are needed. `color` takes the same forms as `background.base`. |

### On the card

| Key | What it is |
|---|---|
| `pointer` | The cursor. See below. |
| `lights` | Dims the card and lights the parts you name. See below. |
| `swaps` | Each `{ "region", "at", "dur" }` switches one region to the end state halfway through its span. Add `"from": "task.1"` to move that part from the start lift to a named destination on the end lift. The destination appears and the tick sounds at the end of the move. Use each source once. |
| `covers` | A list of `{ "region", "until", "fade" }`. Hides a part until a time. Use it for a figure that would give away the result. `fade` is 0.2 by default. |
| `draw` | `{ "region", "at", "dur", "ease" }`. Uncovers a region from left to right, such as a chart. |
| `typing` | `{ "part", "text", "at", "dur" }`. Appends a short suffix to a real field in the starting screen. Include any leading space. Finish before `pacing.reveal` and reveal the full field. Use only input the user actually typed. |
| `tint` | `{ "region", "at", "color" }`. Fades in a subtle fill with a fixed left edge over one result. It tracks the camera and holds until the cut. Omit `color` to use the brand accent. |
| `reveal` | `{ "region" }`. The area that changes in the reveal. It wins over the shot's `regions.row`. |
| `marks` | `{ "pad", "from", "arm", "width" }`. Four brackets that close in on the focus region. Defaults: 18, 1.35, 34, 4. Set `pacing.marks` as well. |
| `burst` | Small ticks that fly out from the focus region. `top` (3) and `side` (1) are how many. `delay` (0.04) counts from the start of the reveal, or set `at`. Also `dur` (0.34), `len` (34), `width` (5), `gap` (22) and `travel` (56). |
| `scrim` | How strongly the band behind the caption darkens, 0 to 1. The default is none. |
| `scrimLead` | The share of the camera's push at which the scrim is full. The default is `focus.lead`. |
| `text` | `{ "headline": [x, y] }`. Where captions sit. |

`covers` and `draw` hide a part with the plain colour behind it. They look wrong over a picture or a gradient.

`pointer`:

| Key | Needed | What it is |
|---|---|---|
| `from` | Yes | `[x, y]` where it starts, in stage pixels. It may be off the stage. |
| `to` | Yes | The part it goes to. A click before the reveal uses its position on the starting screen when both screens have the named part. |
| `glide` | Yes | Span of the move |
| `click` | No | When it clicks |
| `press` | No | The part that dips when clicked |
| `tx`, `ty` | No | Where on the target, 0 to 1. The default is the middle. |
| `arc`, `ease` | No | How far the path bows (70), and its ease (`ae(40,80)`) |
| `leave`, `leaveTo` | No | Span and point for moving away. `leave` needs `leaveTo`. |
| `fadeOut` | No | Span for fading out |

`lights`:

| Key | Default | What it is |
|---|---|---|
| `level` | None | A list of `[at, dur, to]`. The strength of the dimming over time, 0 to 1. It starts at 0, so without this key nothing dims. |
| `holes` | None | A list of `{ "region", "on", "off" }`. `on` and `off` are spans. With no `off`, it stays lit. |
| `dim` | 0.7 | How dark full strength is |
| `pad`, `radius` | 6, 8 | Room around each lit part, and its corners |
| `ease` | `bezier(0.2,0,0,1)` | How each light comes on |

## reveal

How the end lift takes over from the start lift. `pacing.reveal` says when.

| `type` | What happens |
|---|---|
| `dissolve` | The region changes in one frame, half way through the span. A film with no `reveal` settings uses this. |
| `wipe` | The same as `dissolve`, but `preshow` does not apply. |
| `pop` | `regions.value` grows into place, from its right edge |
| `rack` | `regions.value` comes into focus |
| `roll` | The digits of `regions.value` roll from `roll.from` to `roll.to` |

The change covers `layout.reveal.region`, or `regions.row`, or the whole card.

Always give `type` when you set any of these.

| Key | Default | What it is |
|---|---|---|
| `ease` | `motion.reveal` | |
| `fadeIn` | 0.15 | The share of the move in which the end lift fades in, for `pop`, `rack` and `roll` |
| `from` | 0.6 for `pop`, 1.06 for `rack` | Starting scale |
| `blur` | 14 | Starting blur for `rack` |
| `preshow` | `false` | Shows the end lift from the first frame. A roll then waits on its first value, drawn in the end lift's colours. If the colour changes in your app, leave this `false`. |
| `spins` | One full turn | `0` makes each digit roll only the distance it needs |
| `stagger` | 0 | Seconds between digits |

## focus

A veil over the rest of the card while the camera is in. It is not drawn in a shot that has `lights` or `moves`.

| Key | Default | What it is |
|---|---|---|
| `dim` | 0 | How dark, 0 to 1 |
| `blur` | 0 | Blur in stage pixels |
| `pad` | 4 | Room around the focus region |
| `lead` | 1 | The share of the camera's push at which it is full. 0.45 darkens early. |
| `cut` | 0 | Fades the rest of the card away instead, 0 to 1 |

## motion

The eases, and a few habits, for the whole film.

| Key | What it is |
|---|---|
| `enter`, `exit` | Needed. The ease for anything without its own. |
| `camera` | Needed. The ease for camera moves. |
| `cameraBack` | For `unfocus`. The default is `camera`. |
| `uiEnter`, `uiExit` | For the card. The defaults are `enter` and `exit`. |
| `reveal`, `marks` | The default for both is `enter` |
| `anticipate` | `{ "ui", "uiOut", "camera", "cameraBack" }`. Each is `[amount, share]`: a small move the other way first. `[0.035, 0.22]` moves back 3.5 % during the first 22 % of the time. |
| `stagger` | Seconds between the words or lines of a caption. The default is 0.05. |
| `cameraArc` | Bends the camera's path by this many stage pixels |
| `twos` | `true` draws shots at 15 pictures a second, for a hand-made look |

## type

`type.headline` is the caption style. `size` is needed if the film has captions.

| Key | Default | What it is |
|---|---|---|
| `font` | `"inter"` | The only choice |
| `size` | | Stage pixels. 80 reads well on a phone. |
| `weight`, `tracking`, `leading` | 600, 0, 1.12 | Weight, letter spacing in em, and line height |
| `entrance` | `"blur"` | `blur`, `mask` (lines slide up from behind an edge), `words` (one word at a time), `type` (typed out, with no accent colour) or `track` (letters close up) |
| `ease`, `exitEase` | `motion.enter`, `motion.exit` | |
| `from` | 0.82 | Starting scale of each word, for `words` |
| `trackFrom` | 0.6 | Starting letter spacing, for `track` |
| `blink`, `blinks` | 0.53, no end | Caret speed in seconds, and how many times it blinks, for `type` |

## background

Use `{ "type": "ink", "base": "#060709" }` for a dark field with a hint of your accent colour. Both styles take `grain` and `vignette`. The lift and camera settings only affect `blowup`, which uses a drifting copy of your lifts.

| Key | Default | What it is |
|---|---|---|
| `type` | Needed | `"ink"` or `"blowup"` |
| `base` | Needed | The colour under everything, as `#rrggbb` or a CSS function such as `rgb(6, 10, 7)`. Use a very dark one. |
| `lifts` | Only for blowup | One or more lift names, side by side. They repeat to fill the frame. |
| `gap` | 8 | Space between them, 0 or more |
| `scale` | 2.6 | How much they are blown up |
| `blur`, `brightness`, `saturate` | 30, 0.32, 0.8 | |
| `anchor` | Their middle | `[x, y]`, the point that sits in the middle of the stage |
| `drift` | 50 | Size of the slow circle it moves in, in stage pixels |
| `parallax`, `zoomParallax` | 0.15, 0.12 | How much it follows the camera |
| `vignette` | 0.32 for ink, 0.45 for blowup | How dark the corners are. Set it to 0 to leave them alone. |
| `grain` | None | `{ "amp", "fps", "seed" }`, film grain. Try `{ "amp": 3, "fps": 15, "seed": 5 }`. |

## brand.json

```json
{ "name": "Tasklorn", "logo": "logo.svg", "accent": "#abf772", "url": "tasklorn.example", "button": "Plan your week", "fine": false }
```

| Key | Needed | What it is |
|---|---|---|
| `name` | Yes | Your product's name, 1 to 40 characters. The end card shows it if there is no logo. |
| `accent` | Yes | Your colour, as `#rrggbb`. It is used for key words, the horizon, brackets and the button. A bright colour works best, because the film is dark. |
| `url` | Yes | The address on the end card, 1 to 50 characters with no spaces |
| `button` | Yes | The words on the button, 1 to 24 characters |
| `logo` | No | An `.svg` or `.png` file inside the project, or `null`. Use a version made for a dark background. |
| `fine` | No | A line of small print, up to 100 characters, or `false` |

## Making it look good

- **Show the real app.** Do not write a claim the product cannot keep.
- **Build to one moment.** Pick the best real result, make it the `hit`, and give it the longest shot.
- **Three or four shots are enough.** Show the starting point, the action, and the result.
- **Keep words few.** Two to four in the title. Up to three captions: at most 3 words in the first and third, and 5 in the second.
- **Give each caption time.** Words divided by 2.5, plus half a second, fully on screen.
- **Give every cut a cause.** A click can dive into the button, and the next shot can `emerge`. A `whip` out should meet a `whip` in.
- **Do not repeat yourself.** Neighbouring shots should not share an entrance, an exit or an angle. Follow a tilted card with a flat one.
- **Keep angles gentle.** Up to 12 degrees left or right, 4 up or down, and 1 of roll.
- **Leave room for the caption.** While one is up, keep the card's top edge below about y = 200.
- **One thing at a time.** Let one move finish before the next starts.
- **Move, then rest.** Hold still after a big move so people can read.
- **Check it at phone size.** Shrink a still to 400 pixels wide. If you cannot read what matters, frame it closer.
- **Keep numbers in agreement.** The same figure must read the same in every shot.

## Lint codes

`product-demo lint` checks the project. An error stops `stills`, `draft` and `render`. A warning does not.

### Errors

| Code | What to do |
|---|---|
| `VOCAB_GAP` | A key or a word Product Demo does not know. The message lists what it takes. |
| `SPEC_SCHEMA` | A value has the wrong type, or something is missing |
| `SPEC_COPY` | The accent is not in the line exactly once |
| `BRAND_SCHEMA`, `BRAND_LOGO` | Fix `brand.json`, or the logo file it names |
| `LIFTS_MISSING` | Run `product-demo capture` |
| `LIFTS_FAILED` | The last capture had failures. Capture again. |
| `SPEC_PART_MISSING` | There is no lift with that name |
| `LIFT_SURFACE` | A lift is a flat picture. Capture again. |
| `SPEC_REGION_MISSING` | The lift has no such part, the part does not hold those words, or it has no size in the end lift, so there is nothing to show |
| `SPEC_REGION_AMBIGUOUS` | The words are in the part more than once. Use a longer piece of the text. |
| `SPEC_STATES_MISALIGNED` | A shot's two lifts are not the same size |
| `SPEC_ROLL_TEXT` | `roll` does not match the text in the app, more than the digits differ, or the part is a field someone types in |
| `LAUNCH_LENGTH` | The film is under 10 or over 45 seconds |
| `EASE_LINEAR` | An entrance must slow down as it lands, an exit must speed up, and nothing may be linear |
| `CAPTION_READ` | The title or a caption is gone before anyone can read it |
| `CAPTION_OVER_END` | A caption is still there when the end card starts |
| `CAPTION_OVERLAP` | Two captions are up at once in the same place. End one before the next, or move one with `at`. |
| `ACCENT_DARK` | The brand colour cannot be seen on black. Use a brighter one. |
| `PHONE_LEGIBLE` | The title or a caption is too small on a phone. Use 77 stage pixels or more. |
| `END_HOLD` | Leave one still second after the logo settles on a short signature, or after the click and address finish on a longer card |
| `SONG_MISSING`, `SONG_RANGE`, `OFF_BEAT` | The film and its song do not agree. See [music.md](music.md#codes). |
| `HIGHLIGHT_SPILL` | A light covers part of a neighbour. Lower `lights.pad`, or name a tighter part. |

### Errors while drawing

These need the browser, so they stop `stills`, `draft` and `render`, not `lint`.

| Code | What to do |
|---|---|
| `CAPTION_WIDE` | A caption line is too long for the frame. Use fewer words, or split it with `\n`. |
| `ROLL_SPLIT` | The number cannot roll without moving. Name a part that holds only the number, or use `pop` or `rack`. |
| `REGION_TEXT_MISSING`, `REGION_TEXT_AMBIGUOUS` | The words in a `{ "part", "text" }` region are not on screen exactly once |

### Warnings

| Code | What it means |
|---|---|
| `LAUNCH_LENGTH` | Over 35 seconds |
| `CAPTION_READ` | The title or a caption is a little short to read well |
| `CAPTION_WORDS` | More than 3 words in the first or third caption, or 5 in the second |
| `CAPTION_PER_CUT` | More than three captions, or none that stays across a cut |
| `ACCENT_WORDS` | The accent is more than one word |
| `ACCENT_DARK` | The brand colour is hard to see on black |
| `ONE_LEAD` | Two big moves happen at once |
| `HERO_SHORT` | The shot with the `hit` is not the longest |
| `CUTS_PER_SECOND` | Two cuts within one second |
| `CRAMPED` | The part a shot is about, or the part it clicks, is too close to the edge |

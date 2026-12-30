# Animated illustrations for Launch

Put a `graphic` array on `bookends.title` (assemble only), a body shot, or a short signature ending (`bookends.end`). The same data plays in stills, drafts and final exports. The canvas is transparent, 1920 × 1080, with the origin at top left. Later shapes draw on top. The title appears above the drawing, which fades automatically during the title exit. In a shot the drawing sits above the real screen and below captions. Leave the controls and evidence visible. Set its own fade with opacity.

## Drawing commands

- `["let", "name", value]` stores a number for later commands in this group. Pick a new name starting with a letter. Use letters and digits only.
- `["repeat", count, [commands...]]` draws 2 to 256 copies. Use integer count. Inside, n goes from 0 to count minus one. i goes from 0 to 1 inclusive. No nested repeats.
- `["text", paint, opacity, "label", "bold", "left", x, centerY, size, maxWidth]` draws one line of up to 80 characters. Use "regular" or "bold" for Inter and "mono" for IBM Plex Mono. Choose "left", "center" or "right" for the horizontal anchor. The font shrinks proportionally to fit. Animate the numeric fields along with the illustrated object. Use real headings, filenames and values from the evidence. Avoid placeholder strokes. Use captions for narration.
- `["land", "partName", [left, top, width, height], [commands...]]` groups an object on the assemble title. Give its resting bounds in stage pixels as four fixed numbers. Draw inside the group in absolute stage coordinates. The player moves the group into the named part of the first starting capture during the title exit. It preserves proportions and fades only at the end. Finish the group's own animation before the exit. Leave the object visible at its full resting size. Keep the arriving screen level and still during the overlap. Use separate groups for separate destinations. Only use land at the top level of the title.
- `["ellipse", paint, opacity, width, cx, cy, radiusX, radiusY]`
- `["rect", paint, opacity, width, left, top, sizeX, sizeY]`
- `["path", paint, opacity, width, "M", x, y, "C", ax, ay, bx, by, x, y, "L", x, y, "Z"]`. Start with M. Use any sequence of M (move), L (line), Q (quadratic, four numbers), C (cubic, six numbers), Z (close). Give each segment its own letter. Use absolute positions.

Opacity runs from 0 to 1. Width 0 fills. A positive width strokes in pixels. For paint use "#rrggbb", "#rrggbbaa", `["linear", x1, y1, x2, y2, color1, color2, ...]` or `["radial", cx, cy, radius, color1, color2, ...]`. Gradients take 2 to 8 equally spaced hex colors.

Numeric arguments accept numbers or arithmetic strings up to 240 characters. t is local seconds, u is fractional shot time from 0 to 1, pi is π. Use parentheses, + - * /, sin(x), cos(x) in radians, abs(x), sqrt(x), floor(x), min(a,b), max(a,b), mix(start,end,amount) for linear interpolation and ease(start,end,x) for a smooth 0 to 1 change clamped outside the interval. Use explicit multiplication. No other functions, scripts, external assets or random values. Limit each group to 96 commands. Stay under 1200 shapes and 24000 command entries after repeats.

For example, these two independent endpoints join into one line over a second. Substitute a relationship measured in your own product.

```json
[
  ["let", "gap", "180*(1-ease(0.2,1.2,t))"],
  ["path", "#ffba64", 1, 9, "M", 460, 650, "L", "960-gap", 650],
  ["path", "#83edae", 1, 9, "M", "960+gap", 650, "L", 1460, 650]
]
```

Run `product-demo lint my-film` and `product-demo stills my-film`. Check the graphic at the start, during its change and where it hands off to the interface. Check the rendered draft for timing.

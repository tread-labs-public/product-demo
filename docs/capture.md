# capture.json

`capture.json` tells Product Demo which parts of your app to copy. `product-demo capture <dir>` opens the app in Chrome, runs the steps in order, and saves each part as a **lift**: a frozen copy of the real page, with its text, styles and fonts. The film then moves these copies, so they stay sharp at any zoom.

The file is data. Nothing in it is run as code.

- [Example](#example)
- [Settings](#settings)
- [Steps](#steps)
- [Locators](#locators)
- [Lifts and parts](#lifts-and-parts)
- [Sign in to your app](#sign-in-to-your-app)
- [What capture writes](#what-capture-writes)
- [What does not copy](#what-does-not-copy)
- [Troubleshooting](#troubleshooting)

## Example

```json
{
  "url": "http://localhost:3000",
  "viewport": [1280, 800],
  "steps": [
    { "goto": "/tasks" },
    { "fill": { "label": "New task" }, "value": "Write the launch post" },
    { "press": "Enter" },
    { "wait": { "text": "Write the launch post" } },
    {
      "lift": "list",
      "target": { "testid": "task-list" },
      "parts": {
        "title": { "css": "h2" },
        "row": { "css": "li", "all": true },
        "plan": { "role": "button", "name": "Plan my week" }
      }
    }
  ]
}
```

## Settings

| Key | Needed | What it is |
|---|---|---|
| `url` | One of `url` or `app` | The address of a running app, `http` or `https`. Do not put a user name or password in it. |
| `app` | One of `url` or `app` | A folder of static files inside the project. Product Demo serves it on your machine while it captures. Files and folders whose names start with a dot are not served. |
| `viewport` | No | `[width, height]` in CSS pixels, 100 to 4000 each. The default is `[1280, 800]`. |
| `storageState` | No | The path of a saved login. See [Sign in to your app](#sign-in-to-your-app). |
| `steps` | Yes | The list of steps. At least one must be a `lift`. |

Any other key is an error. Pages are captured at twice their CSS size.

## Steps

Each step has exactly one of these.

| Step | What it does |
|---|---|
| `{ "goto": "/path" }` | Opens a path of the app. It must start with one `/`. With no `goto` as the first step, capture opens `url` as written, or `/` for an `app` folder. |
| `{ "click": L }` | Clicks an element. |
| `{ "fill": L, "value": "text" }` | Replaces what is in a field. |
| `{ "hover": L }` | Moves the pointer over an element. A lift right after a hover keeps the hover style. Any other lift moves the pointer away and removes focus first. |
| `{ "press": "Enter" }` | Presses a key. Use [Playwright's key names](https://playwright.dev/docs/api/class-keyboard#keyboard-press), such as `Escape` or `Control+K`. |
| `{ "wait": L }` | Waits until an element is visible. |
| `{ "lift": "name", "target": L, "parts": { } }` | Copies an element. |

`L` is a locator. Each step waits up to 15 seconds for its element, and may take two minutes in all.

A browser box that asks "Are you sure?" (`confirm()`) is always answered with Cancel, and an `alert()` is closed. If a click needs a yes, lift the screen another way, or turn the question off in your test app.

There is no fixed pause. Wait for something the user would see, such as the new row or the "Saved" message.

If a lift fails, the later steps still run, clicks included, so that you see every bad lift at once. If any other step fails, the run stops there.

## Locators

A locator is one of these.

| Locator | Finds |
|---|---|
| `{ "role": "button", "name": "Save" }` | An element by its accessibility role. `name` is its label, and may be left out. |
| `{ "text": "Saved" }` | An element by its text |
| `{ "label": "Email" }` | A form field by its label |
| `{ "testid": "task-list" }` | An element by its `data-testid` |
| `{ "css": ".card h2" }` | An element by a CSS selector |

Text, labels and role names match in any case, and match part of the text. A locator must find exactly one element. If it finds more, the step fails and tells you how many.

## Lifts and parts

`target` is the element to copy. Pick a whole card or panel, not a single button. In the `launch` style it becomes a floating card in the film.

The `pro-max`, `signal` and `pixel-ember` styles need the **whole screen**. Pick the element that holds your whole app. `<body>` itself cannot be lifted, so if there is no such element, wrap your app in one.

`parts` names the pieces inside it that the film will use: what the camera frames, what the cursor clicks, what lights up. Part locators look inside the target only.

- Give a part a tight box. Name the button's label, not the empty row around it.
- Add `"all": true` to name every match. `"row": { "css": "li", "all": true }` gives you `row.1`, `row.2` and so on, in page order.
- Names of lifts and parts may hold letters, digits, `_` and `-`. Two lifts may not have names that differ only in capitals.
- A lift may be 8190 pixels at most on each side, and about 16 million square pixels in all.

To show a change, lift the same target twice: once before the click and once after. Give both lifts the same part names. Both must be the same size, so keep the page layout steady. A shot can then go from one to the other.

## Sign in to your app

Use a test account. Never your own, and never a customer's.

This opens Chrome. Sign in, then close the window. Your login is saved to `auth.json` in your project. Run it from your app's folder, where Product Demo is installed:

```bash
npx playwright-core open --channel=chrome --save-storage=my-film/auth.json http://localhost:3000
chmod 600 my-film/auth.json
```

The second line stops other accounts on your computer from reading it.

Then add `"storageState": "auth.json"` to `capture.json`.

**`auth.json` works like a password.** Anyone who has it can use that account. Keep it out of git, do not share it, and delete it when you are done.

Product Demo masks password fields, and hides long tokens from the login file if they show up in a lift. It cannot know what else on your page is private.

**Only capture an app you trust.** While it captures, Product Demo turns off the page's Content Security Policy, because it has to add a style to the page and read its files. A script that the policy would normally block can then run, signed in as your test account.

## What capture writes

Each lift gets a folder, `lifts/<name>/`:

| File | What it holds |
|---|---|
| `markup.xhtml`, `styles.css`, `fonts.css` | The copied element. The film draws these. |
| `parts.json` | The size of the lift, and the box and text of each part |
| `ref@2x.png` | A screenshot of the element in your app |
| `check@2x.png`, `diff@2x.png` | The copy drawn on its own, and how it differs from the screenshot |
| `fragment.html` | The copy as a page of its own |

`lifts/lift-report.json` lists every lift with its size and any warnings. When a click follows a lift, the report can also include a point and box for the control in that lift. The reviewer uses them to check the pointer. For older captures the director can measure an unambiguous role on the saved screen without reopening the app.

After each lift, Product Demo draws the copy and compares it with the page. If they differ, the lift fails.

A new capture replaces the whole `lifts/` folder, and only when every lift worked. If one fails, your last good `lifts/` stays. The failed attempt is left in `lifts.tmp/` for you to look at.

**Check `lifts/` before you share it.** A lift holds everything inside the element you picked. That includes text the page hides, field values, links and images. It also keeps ids, class names and `data-` values, there and on the elements around it. It is not only what the film shows.

Most other attributes are left out, such as `hx-headers` and `x-data`, which can hold tokens. Links are cut at `?` and `#`. CSS that selects on such an attribute still works in the copy.

## What does not copy

These stop the capture with `FIDELITY_FAIL`, or give a warning:

- **A size container around the element.** `@container` rules need the box that has `container-type` (`@container` in Tailwind). Lift that box, or an element outside it.
- **Content inside an `iframe` or a web component.** You get a warning.
- **A checkbox in its half-checked state** (`indeterminate`).
- **An open `popover` inside the element.** Lift the popover itself.
- **A table row or cell on its own.** Lift the table.
- **Fonts added by a script** with `new FontFace()`. Load them with `@font-face`.
- **An underline from a link around the element.** Lift the link.
- **Styles for `::marker`, `::placeholder` and similar** where one rule sets a shorthand with `var()` and then changes a part of it, as in `font: var(--f); font-weight: 400`. Set the parts one by one.

## Troubleshooting

Errors look like `product-demo: <CODE>: <detail>`. The detail names the step.

| Code | What to do |
|---|---|
| `CAPTURE_MISSING` | There is no `capture.json` in the folder you named, or it cannot be read. |
| `CAPTURE_SCHEMA` | The file is not valid. Every problem is listed at once. If it is not JSON at all, you get the line to look at. |
| `WRITE_FAILED` | The project folder cannot be written to. Check its permissions and the free disk space. |
| `CHROME_MISSING` | Install Google Chrome, or set `CHROME` to the program's path. |
| `CHROME_LAUNCH` | Chrome is there but did not start. The detail holds the reason. In a container where its sandbox cannot start, set `PRODUCT_DEMO_NO_SANDBOX=1`, and only capture pages you trust. |
| `CHROME_STUCK` | Chrome started but did not answer within 30 seconds. Close other automated Chrome runs and try again. |
| `FFMPEG_MISSING` | Install ffmpeg, or set `FFMPEG` to its path. |
| `APP_MISSING` | The `app` folder is not there, or is not a folder. |
| `STORAGE_STATE` | The login file cannot be read, or is not a Playwright storage state file. Save it again. |
| `PAGE_FAILED` | The page did not open, or answered with an error. Check that your app is running. |
| `LOCATOR_MISSING` | Nothing matched. A part is looked for inside its `target` only. Check the words, and add a `wait` before the step if the page is slow. If your login expired, you may be on the sign-in page. |
| `LOCATOR_AMBIGUOUS` | More than one element matched. Use a `testid` or a closer `css`. For a part, you can add `"all": true` to keep every match. |
| `STEP_FAILED` | The step could not be done. The detail holds the reason. |
| `STEP_TIMEOUT` | A step took more than two minutes. The page may be stuck in a loop. Check that it still answers in a normal browser. |
| `IMAGE_MISSING` | An image you can see in the element did not load in your app. |
| `LIFT_TOO_BIG` | The element is too large for one picture. Lift a smaller part. |
| `SECRET_SHOWN` | The element shows a value from your login file. Lift a smaller element, or use an account that does not show it. |
| `NOT_INLINED` | A picture could not be copied into the lift, or a file is larger than 50 MB. The detail names it. |
| `FIDELITY_FAIL` | The copy does not look like the page. Compare `ref@2x.png` and `check@2x.png` in `lifts.tmp/<name>/`. Read the warnings under the message, then see [What does not copy](#what-does-not-copy). |

### Forms with a field called `style`

In npm version 0.1.0, a form control with `name="style"` or `id="style"` can hide the form's `style` property. Capture may stop with `STEP_FAILED` mentioning `matchAll` or `clone.style.setProperty`. In your test app, rename the field to `filmStyle`, update any matching labels and selectors, then capture again. The source in this repository includes the fix.

### Other common causes of a failed or odd lift

- **The element keeps changing.** `lift` waits up to 15 seconds for an animation to end. Tickers, spinners, clocks and playing video never do, and cannot be copied. The message names the part that moves. Lift a calmer element, or a state where it has stopped.
- **It is cut off.** If a scrolling parent hides part of the element, use a taller `viewport`.
- **It is a WebGL canvas.** It may come out blank. You get a warning.
- **It says `NaN`, `undefined` or `Invalid Date`.** You get a warning. Wait for the data to load, then lift.

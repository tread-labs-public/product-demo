# Security

## Report a problem

Please [report security problems in private on GitHub](https://github.com/tread-labs-public/product-demo/security/advisories/new).

Do not post a security problem in public. Do not put real passwords, tokens or customer data in a report.

Fixes go to the latest version only.

## What to know when you use Product Demo

- **Captures copy what is on screen.** A lift holds the text, links, field values, images and styles of the part you picked, including text the page hides there, and some attributes of the page around it. Use a test account. Look through `lifts/` before you share it or commit it.
- **A login state file is a password.** The file named by `storageState` in `capture.json` holds live session cookies. Keep it out of git, and delete it when you are done.
- **Capture opens the page you name, in a real browser.** Only point it at apps you trust. The steps in `capture.json` really click and type, so they can change data in your app.
- **Capture turns off your page's Content Security Policy.** Product Demo has to run its own code in the page to copy it. If your app holds text from strangers that this policy normally makes harmless, that text could run as code during a capture, with your login. Use a test account that holds only your own data.
- **A render shares some project files on your own machine.** While it runs, other programs on the same computer can read `film.json`, `brand.json`, your logo and `lifts/`. They cannot read the rest of the project, such as the login file.
- **Only use project folders you trust.** Read someone else's `capture.json`, `film.json` and `lifts/` before you run them.
- **`product-demo voice` sends your lines to ElevenLabs.** The request includes the text in `voice.json`, the voice and the model. `render` does the same when you choose ElevenLabs there. It reads your key from `ELEVENLABS_API_KEY` or asks for it in the terminal, and does not print it or save it. With `--built-in` it sends nothing. Keep the key out of project files.
- **Astra sends images and text to OpenAI.** Check captures and use fictional data before running `direct` or `--polish`. Directed drafts and renders send the brief, scene times and frames for review. Up to two revisions can resend the edit, brand details, captures and reviewed frames. The brief is stored in your user configuration folder. Use `--offline` to skip these calls. Both `qc` and `--qc` send frames. Only `--share-script` includes the timed narration text. See [direction and review](docs/direction.md).

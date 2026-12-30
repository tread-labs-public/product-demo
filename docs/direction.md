# Direct and review a film with Astra 6.3

Run these commands from a project where you installed the package. Use a recent Codex command line signed in to an account with access to `gpt-6.3-astra`, or set `OPENAI_API_KEY` in your shell. A key takes priority. Calls use your account and can incur charges.

## Try the planner

```sh
npx product-demo init my-film
npx product-demo capture my-film
npx product-demo direct my-film --brief "Follow six tasks from the inbox into the week."
npx product-demo stills my-film
npx product-demo draft my-film
```

For your own project, replace the sample app, capture steps and brand before capture. Use a test account. Check all the images before running `direct`. A screenshot can contain real names, balances or credentials. Choose a style at initialization. The director keeps it. Capture whole screens with named parts for each interaction. Show a real result after the press. See [capture](capture.md).

## What the director sees

Every direction, revision and review starts with two ordered sheets of 20 frames from the [example gallery](https://product-demo.testnet.deployontread.com/examples). The package carries [the first sheet](../web/server/astra/film-01.jpg) and [the second sheet](../web/server/astra/film-06.jpg). Each call checks the files and requires a visual detail and an observation about a transition from each film.

Direction sends those images, the format guide, your brief, the product name, button and accent, named part boxes, the current valid edit and up to 12 resized capture images to OpenAI. Larger sets are sampled across the capture. Revisions include review notes. Check the content yourself. The tool cannot redact private information in images. It does not send login state, raw page markup or audio.

The director chooses the story, actions, timing and wording within the selected style. It can try up to three edits to resolve errors. The package checks each proposal against the style, captured parts and timing rules. A valid edit replaces `film.json`. The previous version goes to `out/film.before-direct.json` and the visual decisions to `out/direction.json`. Direct before syncing music or recording narration. Review and adjust the generated edit for accuracy.

## What makes each film different

Give the director the real starting state, the action and the evidence. You can leave the visual metaphor open. The general prompt asks what would still explain the feature with the captions and branding hidden. It asks for three different ways to show that change. The chosen idea should shape the opening, the interaction and the proof.

In the default Launch style, a second Astra call studies the same references and captures. It receives the proposed edit and designs an [animated illustration](graphics.md) for the title. It gets the positions of the real controls after camera framing. A detail from the opening can return during the result or behind the closing signature. The signature can also carry the measured result from a named part on the last screen. The other styles use their own motion tools. Each Launch illustration can take up to three attempts in addition to the edit calls. This adds time and may increase cost. An invalid drawing leaves your edit untouched.

Read `art.alternatives`, `art.choice` and `art.light` in `out/direction.json` to compare the treatments and see the lighting decision. Edit `bookends.title.graphic`, `bookends.end.graphic` or a shot's `graphic` in `film.json` to refine the result locally. These are drawing instructions with a limited set of shapes and arithmetic. The player never executes code supplied by a model.

## Review and revise

After `direct`, run `draft` or `render` as usual. A separate Astra call reviews the actual video. It sees the brief, scene times and 48 decoded frames. The sample covers the film and includes frames around short interactions. Launch also checks measured click targets, timing and the source of the closing result when available.

A pass requires approval, no open issues and at least 8 out of 10 for story, visual concept, lighting, craft, motion and readability. With `render --master`, the ordinary export and master must both pass for the same edit. The reviewer cannot hear the audio or check every frame. Watch the whole film too.

On failure the director gets timed fixes and images from the strongest cut so far. It also gets the direction inputs again, including up to nine capture images. It can keep the illustration or redraw it. The package validates the new edit, renders it and requests a fresh review. This can take up to three cuts per command. Each additional call and render takes time and may cost money. A repeated edit stops the run early.

The selected edit and video stay together. Check `out/draft.qc.json`, `out/film.qc.json` or `out/film-master.qc.json`. If no cut passes, the command exits with status 1 and prints `REVISE`. It favors the highest minimum score, then the smallest total shortfall, fewer issues and a higher total score. The folder printed by the command contains `history.json`, numbered attempts and a `before` folder for replaced files. If your edit changes during review, the command stops and leaves the attempts there.

The setting, brief and fingerprints of the edit and direction inputs live in your user configuration folder. A copy of the project starts offline. An older review setting or a change to the edit or direction inputs gives you one review without automatic edits. Use `--polish` to request revisions for one run. Make revisions before syncing a song. A synced edit supports review only.

```sh
npx product-demo draft my-film --polish --brief "Show a week planned from six tasks."
npx product-demo render my-film --master --polish --share-script
```

Add a [voiceover](music.md#add-a-voiceover) before final rendering or use `--no-voice`. With a recording, automatic revisions preserve scene boundaries. They do not record new takes. Only add `--share-script` with `--polish` if you want to send the text and timing of the recorded lines to OpenAI. The package checks `voice.json` against the project takes first. The audio stays local.

Use `--qc` on a draft or render for a single review without changes. Use `--offline` to skip Astra. To review a video already on disk, run `npx product-demo qc my-film`. Add `--draft` or `--master` to choose another output. To revise manually from the review, run `npx product-demo direct my-film --revise`. Add `--draft` for draft notes. The command checks the video fingerprint first. Render and review the new edit.

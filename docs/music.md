# Music and voice

Every film has its own sound effects, music and a voiceover.

- **Music** is there from the start. Product Demo comes with 14 songs in its `music/` folder. `draft` and `render` pick one for each project, and print its name. The same project folder always gets the same song.
- **The voiceover** is yours to add. Bring recordings, let ElevenLabs make them on your own account, or use your computer's built-in voice, which may not be as good. In a terminal, `render` asks which. Where it cannot ask, it stops with `VOICE_NEEDED`. `--no-voice` makes a film without a voice.

To choose another of the 14, give its path: `--music node_modules/@tread-labs/product-demo/music/music-3.m4a`. The numbers go from 1 to 14.

**You must have the right to use your own files in your video.** Buying a song, or hearing it on a streaming service, does not by itself give you that right. Some licences let you use a song in a video but not share the song itself. The `song` command copies the song into your project, so check that before you put the project in a public place.

There are two ways to use a song you choose, your own or one of the 14:

| | What you get |
|---|---|
| [`product-demo song`](#cut-the-film-to-a-song) | The film is cut to the song. The song's drop lands on the film's big moment. |
| [`--music`](#play-a-song-under-the-film) | The song plays from its start, under a film that keeps its own timing |

## Cut the film to a song

Do this when the film's words and shots are ready:

```bash
npx product-demo song my-film --music song.mp3
```

It does four things:

1. Measures the song's tempo, its bars and its drops, and writes them to `song.json`.
2. Copies the song into `my-film/music/`.
3. Adds `soundtrack` to `film.json`. In the `launch` style it also moves the cuts onto the beat, and keeps your film as it was in `film.before-song.json`.
4. Makes `out/song-preview.m4a`, which is the song with clicks on top.

**Listen to the preview.** The high click must fall on the first beat of each bar. A chime marks each drop. The tempo can be measured wrong, and only an ear can tell. A slow song often comes out at twice its tempo, which works too.

| What you hear | What to do |
|---|---|
| The clicks drift, or do not fit the drums | Give the right tempo: `npx product-demo song my-film --bpm 120` |
| The clicks fit, but the high one is on the wrong beat | Change `first` in `song.json`, the second where a bar starts. Then run `npx product-demo song my-film`. |
| The drop is in the wrong place | Change `drop` in `film.json` to another bar. Bars count from 0. Then run `npx product-demo song my-film`. |

`--music` and `--bpm` measure the song again. That sets a new `drop` and removes `cut`, so give the tempo first.

In a `launch` film, each run starts from the cuts the last one left. After a wrong tempo or another song, copy `film.before-song.json` over `film.json` first, and use `--music` again. Otherwise shots can grow longer each time.

Then run `lint`, `stills` and `draft` again, since the shots have new lengths. `draft` and `render` play the song by themselves. Do not add `--music` as well.

After you change the timing of a `launch` film, run `npx product-demo song my-film` again to put the cuts back on the beat.

What lands on the beat depends on the style:

| Style | On the beat |
|---|---|
| `launch` | Every cut, and the `hit` on the drop. The first shot after the title and the end card start on a bar line. |
| `pro-max` | Every cut, and the number in the proof on the drop |
| `signal`, `pixel-ember` | The big moment, on the drop. The rest of their timing is fixed. |

The shots get longer or shorter to reach the beat. With a slow song, a `pro-max` film can grow by several seconds.

A `launch` film needs a title, an end card, and its `hit` in a shot between them. Write the times of `moves`, `swaps`, `pointer` and other motion in each shot, not in the film's own `layout`.

### soundtrack

```json
"soundtrack": { "song": "music/song.mp3", "bpm": 174, "drop": 4 }
```

| Key | Needed | What it is |
|---|---|---|
| `song` | Yes | The song, inside the project |
| `bpm` | Yes | The film's tempo in beats a minute, 60 to 200. It can be up to 3 % from the song's own. The song is sped up or slowed down to match. |
| `drop` | Yes | The bar of the song that lands on the big moment |
| `cut` | No | The song's bars to play, as a list of `[from, to]` pairs. `to` is not played. One pair must start at `drop`. Leave it out, and Product Demo picks the bars. |

Bars have four beats. Songs in other times, such as a waltz, do not fit. Only the first five minutes of a song are used.

## Play a song under the film

```bash
npx product-demo render my-film --music song.mp3
```

The music starts with the film and fades out at the end. A short track repeats. It gets quieter under a voice. The cuts do not follow the beat.

## Add a voiceover

**One recording:** `--voice voice.mp3`. It starts 0.3 seconds in. It must end at least 1 second before the film does, or the render stops with `VOICE_LONG`. The shots do not wait for the words.

**One recording for each scene:** put them in a folder, and give the folder.

```bash
npx product-demo render my-film --voice lines
```

Each line starts with its own scene, or as soon as the line before it ends. The files play in the order of their names, so `01.mp3`, `02.mp3` and so on works well. There must be one file for each scene:

| Style | Scenes |
|---|---|
| `launch` | The title, each shot, the end card |
| `pro-max` | The title, each step, the proof, the close |
| `signal` | `hook`, `sources`, `identity`, `proof`, `instruction`, `close` |
| `pixel-ember` | `hook`, `action`, `result` |

If a line runs too far into the next scene, the render stops with `VOICE_LINES` and says by how much. Shorten the line, or make the scene longer.

Both work with `draft` too, and with a song.

### Record the lines with ElevenLabs

[ElevenLabs](https://elevenlabs.io) turns text into speech. You need your own account and API key. Each recording uses your credits.

**This sends your lines to ElevenLabs.** It is the only part of Product Demo that sends anything to another company. It sends the text, the voice and the model, and nothing from your app or your film.

1. Write one line per scene in the order shown above. The default `launch` example needs five lines. The Pro Max example needs seven. Save this script as `my-film/voice.json` and replace the placeholder with your voice ID.

   ```json
   {
     "voice": "<the ID of a voice in your account>",
     "lines": [
       "Six tasks to plan.",
       "Click Plan my week.",
       "Each task finds a day.",
       "Twenty-four hours planned.",
       "Try Tasklorn."
     ]
   }
   ```

   `model` is optional. The default is `"eleven_v4"`.

2. Put your key in the environment, or let the next command ask for it. It does not show the key or save it. Do not write the key in a project file.

   ```bash
   export ELEVENLABS_API_KEY='<your key>'
   ```

3. Record the lines and listen to them before you render.

   ```bash
   npx product-demo voice my-film
   npx product-demo render my-film
   ```

   `draft` and `render` find the recordings in `voice/` by themselves.

The recordings go into `voice/`. Run the command again after you change a line: only the changed lines are recorded. For another take of the same line, delete its file first.

Cut the film to its song before you record. That can change how long each scene is. A line of two to seven words fits most scenes.

Check that your ElevenLabs plan lets you use the voice in your video.

### Use your computer's built-in voice

```bash
npx product-demo voice my-film --built-in
```

This needs no account and no key, and sends nothing. **The result may not be as good as ElevenLabs.** It reads the same `voice.json`, without the need for a `voice`. It uses `say` on macOS and [`espeak-ng`](https://github.com/espeak-ng/espeak-ng) on Linux, which you install yourself. It does not work on Windows.

If your AI assistant can make speech itself, it can save one file for each scene in a folder instead. Then use `--voice <folder>`.

Check that the voice you use may be used in your video.

## The mix

A film with a song of its own, or with a folder of lines, is mixed to -14 LUFS, a common loudness for online video. The render prints the level it measured. The music gets quieter under the voice. The effects play over it.

## Codes

`lint` prints these. They stop a render.

| Code | What to do |
|---|---|
| `SONG_MISSING` | The song or `song.json` is gone, or the song is not the file that was measured. Run `product-demo song` with `--music`. |
| `SONG_RANGE` | A bar or the tempo does not fit the song. The detail says which. |
| `OFF_BEAT` | A cut is not on its beat. Run `product-demo song <dir>` again. |

[errors.md](errors.md) has the codes of the `song` and `render` commands.

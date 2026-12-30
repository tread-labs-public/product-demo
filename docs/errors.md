# Error codes

A command that fails prints `product-demo: <CODE>: <detail>` and exits with 1. The detail names the file, step or setting to look at.

These codes have their own tables:

- `product-demo capture`: [capture.md](capture.md)
- `product-demo lint`, and the check at the start of `stills`, `draft` and `render`: [launch](film-format.md#lint-codes), [pro-max](styles/pro-max.md#lint-codes), [signal](styles/signal.md#lint-codes) and [pixel-ember](styles/pixel-ember.md#lint-codes)

## Every command

| Code | What to do |
|---|---|
| `USAGE` | The command line is wrong. The detail says how. `product-demo --help` lists the commands. |
| `NODE_VERSION` | Install a newer Node. |
| `PROJECT_MISSING` | There is no folder with that name. Check the path. |
| `FILE_MISSING` | A project file is not there. [film-format.md](film-format.md) says which files a project has. |
| `FILE_UNREADABLE` | A project file is there but cannot be read, or it is a folder. Check its name and permissions. |
| `BAD_JSON` | A file is not valid JSON. The detail gives the line. Look for a missing or extra comma or quote. |
| `UNEXPECTED` | A fault in Product Demo. Please report it, without private data. |

## `init`

| Code | What to do |
|---|---|
| `NOT_EMPTY` | The folder already holds files. Name a new one. |
| `INIT_FAILED` | The folder cannot be made, read or written to. |

## The project

| Code | What to do |
|---|---|
| `LINT` | How many problems were found. Each one is printed above it. |
| `STYLE_UNKNOWN` | `style` in `film.json` is not one of the four styles. |
| `BRAND_LOGO` | The logo in `brand.json` is not in the project, or is not an image. |
| `LIFTS_MISSING` | Run `product-demo capture` first. |
| `LIFTS_BROKEN` | The files in `lifts/` are not as capture wrote them. Run `product-demo capture` again. |

## `song`

| Code | What to do |
|---|---|
| `MUSIC_MISSING` | There is no song at that path. |
| `FFMPEG_MISSING` | Install ffmpeg, or set `FFMPEG` to its path. |
| `OUT_LINK`, `OUT_WRITE` | A project file or folder it writes to is a link, or cannot be written. Remove the link, or check the folder's permissions. |
| `SONG_MISSING` | The project's song is gone, or `song.json` has a mistake. The detail says which. Fix it, or run `product-demo song` with `--music <file>`. |
| `SONG_RANGE` | `drop`, `bpm` or `cut` in `film.json` does not fit the song. The detail says which. |
| `SONG_UNREADABLE` | ffmpeg cannot read the song, or it is silent or under four bars long. Try another file. |
| `SONG_EXISTS` | The project's `music` folder has a different song with the same name. Rename your file. |
| `OFF_BEAT` | The cuts cannot move to the beat. The detail says why: a shot with too little rest, a film without a title or end card, or times in the film's own `layout`. |

## `voice`

| Code | What to do |
|---|---|
| `VOICE_SCRIPT` | `voice.json` is missing or has a mistake, or `voice/` holds a file this command did not make. The detail says which. See [music.md](music.md#record-the-lines-with-elevenlabs). |
| `VOICE_NO_KEY` | Set `ELEVENLABS_API_KEY`, or run the command in your own terminal, where it asks for the key. With no key, use `--built-in`. The result may not be as good. |
| `VOICE_BUILT_IN` | The computer's voice did not work. It needs macOS, or `espeak-ng` on Linux, and ffmpeg. |
| `VOICE_API` | ElevenLabs refused, or could not be reached. The detail has its answer: often a wrong key, an unknown voice, or no credits left. |
| `VOICE_LINES` | A line is too long for its scene. Shorten it and run the command again. |

`OUT_LINK` and `OUT_WRITE` mean the same as for `song`.

## `stills`, `draft` and `render`

| Code | What to do |
|---|---|
| `CHROME_LAUNCH` | Install Google Chrome, or set `CHROME` to its path. In a container, see `PRODUCT_DEMO_NO_SANDBOX` in the README. |
| `FFMPEG_MISSING` | Install ffmpeg, or set `FFMPEG` and `FFPROBE` to its two programs. |
| `MUSIC_MISSING`, `VOICE_MISSING` | The sound file is not there, or holds no sound ffmpeg can read. |
| `VOICE_NEEDED` | The film has no voiceover, and there was no terminal to ask in, or you left the question. Run `product-demo voice`, add `--built-in` for your computer's voice (the result may not be as good), or give a recording with `--voice`. `--no-voice` renders without one. On a draft it is only a warning. See [music.md](music.md#add-a-voiceover). |
| `VOICE_LONG` | The voice is too long for the film. Make the shots longer, or the script shorter. |
| `VOICE_LINES` | The folder of recordings does not fit the film's scenes. The detail says which line, and by how much. See [music.md](music.md#add-a-voiceover). |
| `MIX_LEVEL`, `MIX_VOICE`, `MIX_DROP` | Warnings. The film is too loud or too quiet, the voice is hard to hear over the music, or the song's drop misses the big moment. Listen to the film. |
| `LIFT_PLATFORM_MISMATCH` | The lifts come from another Chrome version or system. Run `product-demo capture` again on this machine. |
| `OUT_LINK` | `out` or `out/stills` in the project is a link. Remove it. |
| `OUT_WRITE` | A file could not be written or read. Check the free disk space and the folder's permissions. |
| `DEGRADED` | A warning. The film shows a lift as a flat picture, because it could not be copied in full. |
| `FILM_JS_ERROR` | The film page could not build your film. The detail has a second code and the reason. |
| `FILM_ASSET_MISSING`, `IMAGE_DECODE_FAILED`, `FONT_NOT_LOADED` | A file the film uses is gone or damaged. Run `product-demo capture` again, and check your logo. |
| `NETWORK_ESCAPE` | Something in a lift asked for a file on the internet. The film may only use the project's own files. Run `product-demo capture` again. |
| `RENDER_TIMEOUT`, `WORKER_TIMEOUT` | Chrome made no progress for 90 seconds. Close other heavy programs and run it again. |
| `STOPPED` | You, or another program, ended the command. The exit code is 130, 143 or 129. |
| `RENDER_KILLED` | The system ended the render, often because memory ran out. Close other programs and run it again. |
| `RENDER_FAILED` | A cut stopped before review. Check the render error printed above it. The previous export is intact. |
| `FFMPEG_FAILED`, `OUTPUT_BAD` | ffmpeg stopped or wrote a wrong file. Check the free disk space and your ffmpeg version. |
| `WORKER_FAILED`, `CAPTURE_FAILED`, `CAPTURE_SIZE` | Chrome stopped or gave a wrong picture. Run it again. If it comes back, please report it. |
| `FILM_LOAD`, `FILM_CONTRACT`, `SEEK_THREW` | The film page failed. Run it again. If it comes back, please report it. |
| `ARGS` | `film.json` has a `soundtrack` and you also gave `--music`: use one of them. When you run `render.mjs` yourself, an option can also be wrong. |

## Direction and review

| Code | What to do |
|---|---|
| `ASTRA_CONFIG`, `ASTRA_AUTH` | Sign in with a current Codex command line or check the OpenAI key and model access. |
| `ASTRA_INPUT` | Check the project files, captures, selected cut and brief. |
| `ASTRA_REFERENCES` | Reinstall the package to restore both required reference sheets. |
| `ASTRA_LIMIT`, `ASTRA_TIMEOUT`, `ASTRA_UNAVAILABLE` | Check your usage and connection, then try again. |
| `ASTRA_OUTPUT` | The model returned an incomplete or invalid study, edit or report. Check the detail and try again. |

A review marked `REVISE` also exits with status 1. The video is available for inspection. Use the timed fixes in its report and render again.

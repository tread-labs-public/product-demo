# Third-party work

Product Demo is under the [MIT licence](LICENSE). It includes or installs the work below, each under its own licence.

## Fonts, included

| Font | Files | Licence |
|---|---|---|
| [Inter](https://github.com/rsms/inter), copyright 2016 The Inter Project Authors | `film/template/fonts/Inter-Variable.ttf`, `examples/tasks/app/inter.woff2` (a subset) | SIL Open Font License 1.1: [film copy](film/template/fonts/OFL-Inter.txt), [example copy](examples/tasks/app/OFL-Inter.txt) |
| [IBM Plex Mono](https://github.com/IBM/plex), copyright 2017 IBM Corp., with Reserved Font Name "Plex" | `film/template/launch/fonts/IBMPlexMono-Medium.woff2`, unchanged from the `@ibm/plex-mono` 2.5.0 package | SIL Open Font License 1.1: [licence text](film/template/launch/fonts/OFL-IBMPlexMono.txt) |

## Installed from npm

| Package | Licence |
|---|---|
| [playwright-core](https://github.com/microsoft/playwright), copyright Microsoft Corporation | Apache License 2.0. Its licence and notices are inside the installed package. |

## Programs you install yourself

Google Chrome and ffmpeg are not included. Each has its own licence.

## Your own media

A lift copies images and fonts from your app. The licences of those files still apply to your lifts and your film.

## Browser studio

The separate application under `web/` uses Inter and IBM Plex Mono from the same sources listed above. Its examples are silent copies of films made with the bundled example project. The two walkthroughs use original visuals and sound effects.

The web build includes React, React DOM and Scheduler (MIT), Lucide (ISC and MIT) and Mediabunny (Mozilla Public License 2.0). The lockfile pins the versions. The built site serves their notices and source links at `/licenses.txt`.

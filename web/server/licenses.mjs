import { readFile, writeFile } from 'node:fs/promises'
const notices = [`Film credits

The Product Demo trailer and tutorial use the Lauren voice from ElevenLabs.
The software licence does not cover the recordings in these films.

Product Demo — “I Wanna Kno” by 2 Mello
Make your first film — “Soft Drum and Bass” by penguinmusic
Launch · Rove — “Ultra Speed” by musinova
Pro Max · Rondo — “Wandering Stars” by musinova
Signal · Crowdwave — “Beyond the Signal” by penguinmusic
Pixel Ember · Hopkit — “Cyber Breaks” by musinova`]
notices.push('Geist', await readFile('public/OFL-Geist.txt', 'utf8'))
for (const pkg of ['react', 'react-dom', 'scheduler', 'mediabunny', 'lucide-react']) {
  const path = 'node_modules/' + pkg
  const info = JSON.parse(await readFile(path + '/package.json', 'utf8'))
  notices.push(
    pkg + ' ' + info.version,
    'Source: https://www.npmjs.com/package/' + pkg + '/v/' + info.version,
    await readFile(path + '/LICENSE', 'utf8'),
  )
}
await writeFile('dist/licenses.txt', notices.join('\n\n'))

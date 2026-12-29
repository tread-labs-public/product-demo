import { readFile, writeFile } from 'node:fs/promises'
const notices = []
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

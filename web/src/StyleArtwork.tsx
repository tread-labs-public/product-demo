import { memo, useId } from 'react'
import type { Style } from './model'

const scenes = {
  launch: RiverLoop,
  'pro-max': Rondo,
  signal: Crowdwave,
  'pixel-ember': Mochi,
  scratch: Sketch,
} satisfies Record<Style, React.ComponentType<{ id: string }>>

export default memo(function StyleArtwork({ style }: { style: Style }) {
  const id = useId()
  const Scene = scenes[style]
  return (
    <svg aria-hidden="true" className="style-art" viewBox="0 0 320 160" preserveAspectRatio="xMidYMid slice">
      <Scene id={id} />
    </svg>
  )
})

function RiverLoop({ id }: { id: string }) {
  return (
    <>
      <defs>
        <pattern id={id + 'blocks'} width="72" height="54" patternUnits="userSpaceOnUse">
          <path fill="#26232d" d="M0 0h72v54H0z" />
          <path stroke="#48404a" fill="none" strokeWidth="2.5" d="M0 0H72V54H0zM23 0v54M0 36h72M50 0v36M23 17h49" />
          <path stroke="#342e39" strokeWidth="9" d="M6 6h11M29 28h15M56 9h9M29 44h36" />
        </pattern>
        <linearGradient id={id + 'river'} x2="1" y2=".35">
          <stop stopColor="#14243e" /><stop offset=".55" stopColor="#285878" /><stop offset="1" stopColor="#152337" />
        </linearGradient>
        <linearGradient id={id + 'road'} x1=".1" y1="1" x2=".85" y2="0">
          <stop stopColor="#ff4433" /><stop offset=".5" stopColor="#ff772d" /><stop offset="1" stopColor="#ffce60" />
        </linearGradient>
        <radialGradient id={id + 'shade'} r=".65">
          <stop offset=".4" stopColor="#fa721a" stopOpacity=".06" /><stop offset="1" stopColor="#0e0913" stopOpacity=".64" />
        </radialGradient>
        <path id={id + 'loop'} d="M92 119 71 97 90 47 127 60 163 31 220 51 208 87 240 98 221 139 172 122 144 137z" />
        <path id={id + 'water'} d="M-20 66C92 29 109 154 227 83Q290 45 350 68" />
        <filter id={id + 'glow'} x="-.3" y="-.5" width="1.6" height="2"><feGaussianBlur stdDeviation="8" /></filter>
      </defs>
      <g transform="rotate(19 160 80)">
        <path fill={`url(#${id}blocks)`} d="M-55-80h430v320H-55z" />
        <path fill="#39453f" d="M5 6h50v39H5zM145 51h40v46h-40zM241 97h70v63h-70z" />
        <g fill="none" stroke="#63545a" strokeWidth="4">
          <path d="M-45 139 250-65M171 210 335 4M-60 119H400M-50 49H400M60-50V227M189-50V250M267-60V240" />
        </g>
      </g>
      <g fill="none">
        <use href={'#' + id + 'water'} stroke="#706065" strokeWidth="34" />
        <use href={'#' + id + 'water'} stroke="#131827" strokeWidth="30" />
        <use href={'#' + id + 'water'} stroke={`url(#${id}river)`} strokeWidth="25" />
        <path stroke="#726670" strokeWidth="5" d="M15 103 47 12M118 150 156 38M266 100 284 34" />
      </g>
      <path fill={`url(#${id}shade)`} d="M0 0h320v160H0z" />
      <g fill="none" strokeLinejoin="round">
        <use href={'#' + id + 'loop'} stroke="#ff6317" strokeWidth="17" filter={`url(#${id}glow)`} opacity=".58" />
        <use href={'#' + id + 'loop'} stroke="#50170d" strokeWidth="11" />
        <use href={'#' + id + 'loop'} stroke={`url(#${id}road)`} strokeWidth="8" />
      </g>
      <g fill="#fff5df" stroke="#511d13" strokeWidth="3">
        <circle cx="92" cy="119" r="10" /><circle cx="90" cy="47" r="8" /><circle cx="220" cy="51" r="8" />
      </g>
      <circle cx="92" cy="119" r="5" fill="#ff591b" />
      <ellipse cx="163" cy="100" rx="21" ry="6" fill="#0e091395" />
      <path fill="#fff5df" d="M163 101C153 90 137 75 137 60a26 26 0 1 1 52 0c0 15-16 30-26 41Z" />
      <circle cx="163" cy="60" r="13" fill="#ff631d" />
    </>
  )
}

function Rondo({ id }: { id: string }) {
  return (
    <>
      <defs>
        <radialGradient id={id + 'hall'} cy=".45" r=".65">
          <stop stopColor="#a66cff" /><stop offset=".54" stopColor="#5426c2" /><stop offset="1" stopColor="#150941" />
        </radialGradient>
        <linearGradient id={id + 'velvet'} x2=".2" y2="1">
          <stop stopColor="#ad85ff" /><stop offset=".5" stopColor="#673bdd" /><stop offset="1" stopColor="#311589" />
        </linearGradient>
        <linearGradient id={id + 'light'} x2="0" y2="1">
          <stop stopColor="#fff" /><stop offset=".6" stopColor="#f7efff" /><stop offset="1" stopColor="#c4a0ff" />
        </linearGradient>
        <path id={id + 'seat'} d="M-21 7V-4a21 20 0 0 1 42 0V7q0 6-6 6h-30q-6 0-6-6Zm3 10h36a3 3 0 0 1 0 6h-36a3 3 0 0 1 0-6" />
      </defs>
      <path fill={`url(#${id}hall)`} d="M0 0h320v160H0z" />
      {[0, 1, 2].map(row => (
        <g key={row} transform={`translate(160 ${[24, 90, 162][row]}) scale(${[.88, 1, 1.12][row]})`}>
          {Array.from({ length: 8 }, (_, i) => {
            const seat = i - 3.5
            const chosen = row === 1 && i >= 2 && i <= 5
            return (
              <g key={i} transform={`translate(${seat * 52} ${-2.2 * seat ** 2}) rotate(${seat * -4.8})`}>
                <use href={'#' + id + 'seat'} y="4" fill="#210976" />
                <use href={'#' + id + 'seat'} fill={`url(#${id}${chosen ? 'light' : 'velvet'})`} stroke={chosen ? '#fff' : '#aa80ff'} strokeWidth="1.4" />
                {chosen && (
                  <text fill="#36106e" textAnchor="middle" y="2" fontSize="19" fontWeight="740" letterSpacing="-1">{i + 9}</text>
                )}
              </g>
            )
          })}
        </g>
      ))}
    </>
  )
}

function Crowdwave({ id }: { id: string }) {
  return (
    <>
      <defs>
        <radialGradient id={id + 'space'}>
          <stop stopColor="#056888" /><stop offset=".55" stopColor="#092a57" /><stop offset="1" stopColor="#040e25" />
        </radialGradient>
        <radialGradient id={id + 'orb'} cx=".45" cy=".34" r=".74">
          <stop stopColor="#40f7ff" stopOpacity=".44" /><stop offset=".65" stopColor="#0b5dd6" stopOpacity=".25" /><stop offset=".92" stopColor="#13d4ff" stopOpacity=".46" />
        </radialGradient>
        <g id={id + 'spoke'}>
          <path d="M0 0V-54Q19-35 47-27" stroke="#65fbff" strokeWidth="3" fill="none" />
          <circle cy="-54" r="7" fill="#071833" stroke="#91ffff" strokeWidth="2.8" />
          <circle cy="-54" r="2.5" fill="#79f7ff" />
        </g>
      </defs>
      <path fill={`url(#${id}space)`} d="M0 0h320v160H0z" />
      <g fill="none" stroke="#2bcafe" strokeDasharray=".6 5" strokeLinecap="round" strokeWidth="1.8">
        {Array.from({ length: 18 }, (_, i) => (
          <path key={i} opacity={.25 + i * .025} d={`M-10 ${19 + 4 * i}C63 ${27 + 7 * i} 55 ${159 - 6 * i} 159 81S263 ${170 - 7 * i} 331 ${84 - 4 * i}`} />
        ))}
      </g>
      <g transform="translate(160 80)">
        <circle r="74" fill={`url(#${id}orb)`} stroke="#7efdff" strokeDasharray="1 4" />
        <g fill="none" stroke="#8bedff" opacity=".43">
          <circle r="68" strokeDasharray="1 4" /><circle r="47" /><circle r="30" />
          {[17, 34, 50].map(r => <ellipse key={r} rx={r} ry="73" strokeDasharray="1 5" />)}
        </g>
        {[0, 60, 120, 180, 240, 300].map(angle => <use key={angle} href={'#' + id + 'spoke'} transform={`rotate(${angle})`} />)}
        <circle r="15" fill="#051934" stroke="#73fdff" strokeWidth="5" />
        <circle r="7" fill="#efffff" />
      </g>
    </>
  )
}

function Mochi({ id }: { id: string }) {
  return (
    <g shapeRendering="crispEdges">
      <defs>
        <linearGradient id={id + 'dusk'} x2="0" y2="1">
          <stop stopColor="#240c3d" /><stop offset=".48" stopColor="#bd196d" /><stop offset=".8" stopColor="#ff8196" />
        </linearGradient>
        <pattern id={id + 'stars'} width="92" height="52" patternUnits="userSpaceOnUse">
          <path fill="#ff96cb" d="M6 5h2v2H6zM70 8h3v3h-3zM45 24h2v2h-2zM82 39h2v2h-2zM36 46h3v3h-3z" />
          <path fill="#ffe6d9" d="M21 14h2v8h-2zM18 17h8v2h-8zM62 34h2v2h-2z" />
        </pattern>
        <path id={id + 'pine'} d="M-3 0v-8h-11v-4h4v-6h4v-6h-5v-4h4v-5h4v-10h6v10h4v5h4v4H6v6h4v6h4v4H3v8Z" />
        <g id={id + 'spark'}>
          <path fill="#ff7bbc" d="M-3-11h6v8h8v6H3v8h-6V3h-8v-6h8z" />
          <path fill="#fff4aa" d="M-2-7h4v5h5v4H2v5h-4V2h-5v-4h5z" />
        </g>
      </defs>
      <path fill={`url(#${id}dusk)`} d="M0 0h320v160H0z" />
      <path fill={`url(#${id}stars)`} d="M0 0h320v106H0z" />
      <path fill="#ee488c" d="M0 51h23v-5h18v5h9v6h17v4H0zM320 74h-73v-5h12v-5h23v-7h38z" />
      <path fill="#962064" d="M0 70h22v7h16v7h11v5h15v-5h20v9h14v5h16v8h24v24H0zM320 71h-24v10h-33v8h-13v7h-21v8h-27v32h118z" />
      <g fill="#500f4c">
        <path d="M0 94h23v7h33v8h26v6h30v7h89v-7h30v-6h22v-7h26v-6h41v64H0z" />
        {[[8, 109, 1.3], [30, 112, .83], [67, 119, .6], [94, 123, .86], [232, 120, .72], [264, 112, .84], [285, 110, 1.4], [310, 109, 1.1]].map(([x, y, scale]) =>
          <use key={x} href={'#' + id + 'pine'} transform={`translate(${x} ${y}) scale(${scale})`} />)}
      </g>
      <path fill="#270d36" d="M0 131h35v-6h33v6h22v-6h140v6h31v-6h27v6h32v29H0z" />
      <path stroke="#fa5393" strokeWidth="5" fill="none" d="M0 127h38v-4h30v6h22v-6h140v6h31v-6h27v4h32" />
      <path fill="#b52774" d="M16 142h17v4H16zM62 134h12v5H62zM103 145h19v4h-19zM200 140h17v4h-17zM267 144h10v5h-10z" />
      <use href={'#' + id + 'spark'} x="46" y="121" /><use href={'#' + id + 'spark'} x="246" y="132" />
      <use href={'#' + id + 'spark'} x="85" y="60" /><use href={'#' + id + 'spark'} x="231" y="37" />
      <g transform="translate(100 10) scale(5)">
        <path fill="#37092e" d="M4 0h4v1h1v2h1v4h4V3h1V2h4v1h1v5h1v2h1v6h-1v2h-2v1h1v-1h3v1h1v3h-4v2h-5v-1H9v1H4v-3h1v-2H3v-1H2v-2H1v-6h1V9h2V6H3V1h1z" />
        <path fill="#fa3694" d="M4 1h4v2h1v5h6V3h4v6h1v2h1v5h-1v1h-2v1H5v-1H3v-1H2v-5h1v-1h2V6H4zM6 19h12v2h1v2h-3v-1H8v1H5v-2h1z" />
        <path fill="#ff90ca" d="M4 1h3v1H5v3H4zM5 5h1v3H5zM15 3h3v1h-2v4h-1zM5 8h12v1H7v1H4v2H2v-1h1v-1h2z" />
        <path fill="#fff3db" d="M7 14h10v1h2v2h-2v1H7v-1H5v-2h2zM9 19h6v3H9zM20 19h3v2h-3zM5 2h2v1H5z" />
        <path fill="#37092e" d="M6 12h3v1H6zM15 12h3v1h-3zM10 14h1v1h2v-1h1v1h-1v1h-2v-1h-1z" />
        <path fill="#ff92c9" d="M3 14h3v1H3zM18 14h3v1h-3zM6 19h2v1H6zM16 19h2v1h-2z" />
        <path fill="#ffefcc" d="M18 6h2v1h1v2h-1v1h-2V9h-1V7h1z" /><path fill="#ffad32" d="M18 7h2v2h-2z" />
      </g>
    </g>
  )
}

function Sketch({ id }: { id: string }) {
  return (
    <>
      <defs>
        <radialGradient id={id + 'paper'} cx=".52" cy=".55" r=".64">
          <stop stopColor="#206c60" /><stop offset=".6" stopColor="#103c39" /><stop offset="1" stopColor="#071b20" />
        </radialGradient>
        <pattern id={id + 'dots'} width="16" height="16" patternUnits="userSpaceOnUse">
          <circle cx="8" cy="8" r="1.3" fill="#b7ffdf" opacity=".3" />
        </pattern>
        <linearGradient id={id + 'ink'}>
          <stop stopColor="#6da8ff" /><stop offset=".42" stopColor="#8bffdb" /><stop offset=".7" stopColor="#edffa1" /><stop offset="1" stopColor="#ffae72" />
        </linearGradient>
        <linearGradient id={id + 'chrome'}>
          <stop stopColor="#50b89e" /><stop offset=".26" stopColor="#fbffe4" /><stop offset=".53" stopColor="#caffdf" />
          <stop offset=".76" stopColor="#79d7b9" /><stop offset="1" stopColor="#ffffff" />
        </linearGradient>
      </defs>
      <path fill={`url(#${id}paper)`} d="M0 0h320v160H0z" />
      <path fill={`url(#${id}dots)`} d="M0 0h320v160H0z" />
      <g fill="none">
        <path stroke="#b7ffcb" strokeWidth="1.8" opacity=".7" d="M55 49 213 161M1 60 94 1" />
        <path stroke={`url(#${id}ink)`} strokeWidth="5" d="M-8 117C25 4 64 55 134 105S269 134 328 26" />
      </g>
      <g stroke="#b3ffe6" strokeWidth="3" fill="#0c4b45">
        <circle cx="55" cy="49" r="6" /><circle cx="200" cy="152" r="6" />
        <path d="M127 98h14v14h-14z" />
      </g>
      <g transform="translate(134 105) rotate(47)">
        <path fill="#041d24" opacity=".55" transform="translate(4 6)" d="M0 0-35-48l11-32h48l11 32Z" />
        <path fill={`url(#${id}chrome)`} stroke="#d9ffe2" strokeWidth="2" d="M0-3Q-13-29-35-45l11-27h48l11 27Q13-29 0-3Z" />
        <path fill="#356a5f" opacity=".4" d="M0-3V-72h24l11 27Q13-29 0-3Z" />
        <path stroke="#0b3d36" strokeWidth="4" d="M0-2v-34" />
        <circle cy="-36" r="8" fill="#0c3934" />
        <path fill="#092728" stroke="#b8ffe2" strokeWidth="2" d="M-21-83q0-10 9-10h24q9 0 9 10v9h-42Z" />
        <rect fill={`url(#${id}chrome)`} x="-29" y="-80" width="58" height="11" rx="4" />
      </g>
    </>
  )
}

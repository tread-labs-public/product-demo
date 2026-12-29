import { useId } from 'react'
import type { Style } from './model'

export default function StyleArtwork({ style }: { style: Style }) {
  const id = useId()
  if (style === 'pro-max') return <ProMaxArtwork />
  return (
    <svg aria-hidden="true" className="style-art" viewBox="0 0 240 76">
      {style === 'signal' ? (
        <>
          <defs>
            <linearGradient id={id} x1="0" x2="1" y1="0" y2=".4">
              <stop stopColor="#6b6868" />
              <stop offset=".55" stopColor="#47352a" />
              <stop offset=".85" stopColor="#ffad6a" />
              <stop offset="1" stopColor="#a34314" />
            </linearGradient>
          </defs>
          <rect x="34" y="11" width="93" height="54" rx="7" fill="#17191c" stroke={`url(#${id})`} strokeWidth="1.5" />
          <rect x="80" y="17" width="39" height="11" rx="3" fill="#38393c" />
          <path stroke="#eeefed" strokeWidth="3" d="M87 22.5h25M53 35h46" />
          <circle cx="45" cy="35" r="3" fill="#ff8d43" />
          <path stroke="#424247" strokeWidth="3" d="M43 46h74M43 54h74" />
          <path stroke="#56dfad" strokeWidth="3" d="M43 46h53" />
          <path stroke="#ff9240" strokeWidth="3" d="M43 54h42" />
          <path d="m170 9 29 21-11 34h-36l-11-34zM170 9v30l-18 25m18-25 18 25m-47-34 29 9 29-9" fill="none" stroke="#535156" />
          <path d="m170 19 21 13-11 21-22 3-1-21z" fill="#ff883625" stroke="#ff914a" strokeWidth="1.7" />
          <g fill="#ffbc8b">
            <circle cx="170" cy="19" r="2.25" />
            <circle cx="191" cy="32" r="2.25" />
            <circle cx="180" cy="53" r="2.25" />
            <circle cx="158" cy="56" r="2.25" />
            <circle cx="157" cy="35" r="2.25" />
          </g>
        </>
      ) : style === 'pixel-ember' ? (
        <>
          <defs>
            <linearGradient id={id} x1="0" y1="1" x2="1" y2="0">
              <stop stopColor="#f7431a" />
              <stop offset=".55" stopColor="#ff770f" />
              <stop offset="1" stopColor="#fac94e" />
            </linearGradient>
          </defs>
          <path fill={`url(#${id})`} d="M122 8h18v6h-6v6h-6v6h-6v6h18v6h-6v6h-6v6h-6v6h-6v6h-6v6h-6V56h6V44H98v-6h6v-6h6v-6h6V14h6z" />
          <path stroke="#ff853b" fill="none" strokeWidth="3" d="M90 12H78v12m72-12h12v12M90 64H78V52m72 12h12V52" />
          <path fill="#ff7a24" d="M52 21h4v4h-4zm8 22h6v6h-6zm121-17h5v5h-5zm16 18h3v3h-3zm-26 13h3v3h-3zM28 36h2v2h-2z" />
        </>
      ) : (
        <g transform="rotate(-6 120 38)">
          <rect x="51" y="16" width="108" height="48" rx="6" fill="#222123" stroke="#575453" />
          <rect x="77" y="10" width="112" height="56" rx="6" fill="#181719" stroke="#736d6a" />
          <path stroke="#eee7e2" strokeWidth="3" d="M86 20h27" />
          <path stroke="#726d69" strokeWidth="2" d="M86 28h39m-39 6h20" />
          <path stroke="#423e3c" d="M134 22h46m-46 12h46m-46 12h46m-46 12h46" />
          <path stroke="#ff843f" strokeWidth="2" fill="none" d="m134 49 8-10 7 3 9-13 6 6 7-10 8-4" />
          <rect x="86" y="47" width="33" height="10" rx="3" fill="#ff843f" />
        </g>
      )}
    </svg>
  )
}

const bars = [
  [55, 51], [51, 46], [46, 50], [49, 43], [43, 39], [39, 44],
  [44, 40], [40, 36], [36, 30], [30, 33], [33, 26], [26, 20],
]

function ProMaxArtwork() {
  const id = useId()
  return (
    <svg aria-hidden="true" className="style-art" viewBox="0 0 216 80" fill="none">
      <defs>
        <linearGradient id={id + 'surface'} x1="0" y1="0" x2=".85" y2="1">
          <stop stopColor="#292b2e" />
          <stop offset="1" stopColor="#101114" />
        </linearGradient>
        <linearGradient id={id + 'edge'} x1="0" x2="1" y1="0" y2=".55">
          <stop stopColor="#838486" />
          <stop offset=".45" stopColor="#353639" />
          <stop offset=".8" stopColor="#6b4732" />
          <stop offset="1" stopColor="#ffa366" />
        </linearGradient>
        <radialGradient id={id + 'light'}>
          <stop stopColor="#ff792d" stopOpacity=".5" />
          <stop offset="1" stopColor="#ff792d" stopOpacity="0" />
        </radialGradient>
      </defs>
      <g className="style-chart">
        <rect x="21" y="8" width="131" height="64" rx="10" fill={`url(#${id}surface)`} stroke={`url(#${id}edge)`} />
        <circle cx="38" cy="26" r="8" fill="#ff963b" />
        <text x="38" y="30" textAnchor="middle" fill="#fff" fontSize="12" fontWeight="700" transform="rotate(12 38 26)">₿</text>
        <text x="50" y="29" fill="#eeeef0" fontSize="9.5" fontWeight="550" letterSpacing="-.25">BTC / USD</text>
        <text x="30" y="50" fill="#fff" fontSize="16" fontWeight="530" letterSpacing="-.7">$94,200</text>
        <text x="31" y="62" fill="#7fe8be" fontSize="8.5" fontWeight="500">+1.24%</text>
        {bars.map(([open, close], i) => {
          const x = 95 + 4.25 * i
          return (
            <g key={x} stroke={close > open ? '#ef806f' : '#6cdeb1'} className="style-bar" style={{ animationDelay: `${i * 23}ms` }}>
              <path d={`M${x} ${Math.min(open, close) - 2}V${Math.max(open, close) + 2}`} strokeWidth=".8" />
              <path d={`M${x} ${open}V${close}`} strokeWidth="2.5" />
            </g>
          )
        })}
        <ellipse cx="132" cy="70" rx="48" ry="10" fill={`url(#${id}light)`} />
      </g>
      <g className="style-receipt">
        <rect x="127" y="40" width="68" height="28" rx="8" fill="#111418" stroke={`url(#${id}edge)`} />
        <circle cx="141" cy="54" r="6.6" fill="#143329" stroke="#68dcb0" />
        <path d="m138 54 2.1 2.1 4.2-4.5" stroke="#9af2ca" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        <text x="153" y="58" fill="#fafafa" fontSize="11.5" fontWeight="550" letterSpacing="-.45">1 BTC</text>
        <path d="M156 68h29" stroke="#ffab69" strokeWidth=".8" />
      </g>
    </svg>
  )
}

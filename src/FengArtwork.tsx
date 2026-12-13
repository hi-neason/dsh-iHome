import river from './assets/fengshui-river.webp'

const strokes = {
  photo: 'M3 7h4l2-3h6l2 3h4v13H3ZM16 13a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM18 10h1',
  calendar: 'M3 5h18v16H3ZM7 3v4m10-4v4M3 10h18m-13 5 3 3 5-5',
  checklist: 'M4 4h16v17H4ZM8 3h8v3H8ZM7 11l1.5 1.5L11 10m2 1h4M7 16l1.5 1.5L11 15m2 1h4',
  swap: 'M3 7h17l-4-4m5 14H4l4 4',
  next: 'M4 12h16m-6-6 6 6-6 6',
  back: 'M20 12H4m6-6-6 6 6 6',
  book: 'M5 3h14v18H5a2 2 0 0 1-2-2V5q0-2 2-2Zm-1 15q0-1 2-1h13M8 3v14m3-10h5m-5 3h3',
  entry: 'M2 6q4 .5 10-4 6 4 10 4L19 8H5ZM5 9v12M19 9v12M2 21h20M8 20V10h8v10m-4-10v10m-2-5v1m4-1v1',
  bed: 'M2 19V5m20 14v-6q0-2-2-2H9v5m-7 0h20M2 9h4q2 0 2 2v2H2m12-8h6l-6 3h6',
  kitchen: 'M3 10h18M5 10q0 8 5 8h4q5 0 5-8M3 21h18M5 8q2-5 7-5t7 5m-8-7h2m-3 13q1 1 4 1',
  door: 'M3 21V3h9v18m-9-2h9M9 12v1m5-6q2-4 4-1t4-1m-8 7q2-4 4-1t4-1m-8 7q2-4 4-1t4-1',
  wealth: 'M12 21V9m0 8Q2 17 2 9q9-1 10 8Zm0-2Q21 15 22 7q-9-1-10 8ZM12 11Q6 6 12 1q6 5 0 10ZM5 22q7-3 14 0',
  compass: 'M22 12A10 10 0 1 1 2 12a10 10 0 1 1 20 0ZM16 7l-2 7-7 3 3-7 6-3Zm-6 3 4 4M12 2v2m0 16v2M2 12h2m16 0h2',
  custom: 'M8 3h8m-4 0V1M6 5Q0 12 6 17h12q6-5 0-12ZM9 5q-4 7 0 12m6 0q4-5 0-12M8 19h8m-5 0v4m2-4v4',
  family: 'M3 16q-3-3 0-8t11-4q6 1 5 7m-6 5H8l-5 4 1-5m2-6h8m-8 3h4m4 5q0-5 5-5t3 7l1 3-4-2q-5 1-5-3',
  layout: 'M3 21V3h18v18ZM3 10h7V3m0 18v-7m11-2h-7v4m-8-9h1',
  compare: 'M2 5h8v14H2Zm12 0h8v14h-8ZM2 11h4V5m12 14v-8h4M7 15h3m4-7h4',
  review: 'M4 3h13v8M4 3v18h10M7 7h7m-7 4h4m-4 4h2m11 0a4 4 0 1 1-8 0 4 4 0 1 1 8 0Zm-1 3 4 4',
  upload: 'M3 15v5h18v-5m-9 0V3M6 9l6-6 6 6',
  close: 'M5 5l14 14M19 5 5 19',
  check: 'M4 13l5 5L20 6',
  down: 'M5 9l7 7 7-7',
  pin: 'M12 22Q4 14 4 10a8 8 0 0 1 16 0q0 4-8 12Zm3-12a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z',
}
export function Mark({ name, size = 18 }: { name: keyof typeof strokes, size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={strokes[name]} /></svg>
}

export function Landscape() {
  return <div className="fs-landscape">
    <img src={river} alt="" />
    <div><h1>风水大师<span>宅</span></h1><p>观宅有据，安居有度</p></div>
  </div>
}

export function Luopan() {
  return <svg className="fs-luopan" viewBox="-102 -102 204 204" fill="none" stroke="currentColor" aria-hidden="true">
    {[99, 95, 81, 77, 53, 49, 29, 22].map(r => <circle r={r} key={r} strokeWidth={r === 95 ? 2 : .8}/>)}
    {Array.from({ length: 96 }, (_, i) => <path key={i} transform={'rotate(' + i * 3.75 + ')'} d={i % 4 ? 'M0 -94v5' : 'M0 -94v12'} />)}
    {['北','东北','东','东南','南','西南','西','西北'].map((label, i) => <g key={label} transform={'rotate(' + i * 45 + ')'}>
      <path d="M0 -81V-29" transform="rotate(22.5)" strokeWidth=".7"/>
      <text y="-61" textAnchor="middle" fontSize="14" stroke="none" fill="currentColor">{label}</text>
      {[0,1,2].map(k => <path key={k} transform={'translate(0 '+(-45+6*k)+')'} strokeWidth="3"
        d={[2,1,4,3,5,0,6,7][i] & (1 << k) ? 'M-10 0H10' : 'M-10 0H-2 M2 0H10'}/>)}
    </g>)}
    <circle r="19" fill="currentColor"/><path d="M0-19a9.5 9.5 0 0 1 0 19 9.5 9.5 0 0 0 0 19 19 19 0 0 1 0-38" fill="#23483f" stroke="none"/>
    <circle cy="-9" r="3" fill="currentColor"/><circle cy="9" r="3" fill="#23483f" stroke="none"/>
  </svg>
}

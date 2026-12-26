const GREENS = ['#2f8f5b', '#3fa46c', '#24734a', '#5bb981', '#1f6343', '#7ccb9b']

type Leaf = { x: number; y: number; size: number; angle: number; color: string }

// Feuillage calculé une fois : une spirale régulière, aplatie en couronne, avec des tailles variées.
const LEAVES: Leaf[] = Array.from({ length: 78 }, (_, index) => {
  const radius = Math.sqrt((index + 0.5) / 78)
  const turn = index * 2.399963
  const wobble = Math.sin(index * 12.9898) * 0.5 + 0.5
  return {
    x: 300 + Math.cos(turn) * radius * 250,
    y: 205 + Math.sin(turn) * radius * 165,
    size: 34 + wobble * 30,
    angle: Math.cos(turn) * 28,
    color: GREENS[index % GREENS.length],
  }
})

const VOICES = [
  { x: 190, y: 150, size: 88, color: '#ffb627', dot: '#2b1c00', flip: false },
  { x: 388, y: 118, size: 74, color: '#ebf5ee', dot: '#123829', flip: true },
  { x: 372, y: 262, size: 92, color: '#ffb627', dot: '#2b1c00', flip: true },
  { x: 238, y: 278, size: 66, color: '#ebf5ee', dot: '#123829', flip: false },
]

/** Une feuille-bulle centrée sur (0, 0), pointe en bas à gauche. */
const leafPath = (size: number) => {
  const r = size / 2
  return `M${-r} 0A${r} ${r} 0 1 1 0 ${r}H${-r * 0.72}Q${-r} ${r} ${-r} ${r * 0.72}Z`
}

/** L'arbre à palabres : on se réunit dessous pour discuter, et ses feuilles sont des bulles. */
export function PalabreTree({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 600 560" className={className} aria-hidden="true">
      <ellipse cx="300" cy="528" rx="235" ry="16" fill="#0c291d" />
      <g fill="none" stroke="#7a5230" strokeLinecap="round">
        <path d="M296 526C306 450 296 400 300 330" strokeWidth="44" />
        <path d="M300 400C270 350 220 320 160 262" strokeWidth="22" />
        <path d="M302 390C340 340 390 320 442 250" strokeWidth="22" />
        <path d="M300 340C298 290 305 250 300 190" strokeWidth="18" />
      </g>
      {LEAVES.map((leaf, index) => (
        <path key={index} d={leafPath(leaf.size)} fill={leaf.color} transform={`translate(${leaf.x} ${leaf.y}) rotate(${leaf.angle})`} />
      ))}
      {VOICES.map((voice, index) => (
        <g key={index} transform={`translate(${voice.x} ${voice.y})`}>
          <path d={leafPath(voice.size)} fill={voice.color} transform={voice.flip ? 'scale(-1 1)' : undefined} />
          {[-1, 0, 1].map((dot) => (
            <circle key={dot} cx={dot * voice.size * 0.2} cy="0" r={voice.size * 0.06} fill={voice.dot} />
          ))}
        </g>
      ))}
    </svg>
  )
}

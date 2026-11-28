// Paints one frame of a diagram. Everything that moves comes from the frame; this
// component decides only how things look (see design/Concept.dc.html).
import { memo, type CSSProperties } from 'react';
import type { CircuitFrame, DiagramFrame, EntityFrame, PacketFrame } from '../../lib/diagram/frame';
import { getLinkGeometry } from '../../lib/diagram/geometry';
import type { DiagramDefinition, EntityDefinition, EntityKind } from '../../lib/diagram/types';
import { block } from '../../lib/isometric';
import styles from './DiagramScene.module.css';

/** Color family of each kind of entity. */
const PALETTE: Record<EntityKind, string> = {
  server: 'blue',
  balancer: 'orange',
  clients: 'slab',
  function: 'orange',
};
const COLORS = [...new Set(Object.values(PALETTE))];

/** Distance from the center of an entity up to its label. */
const LABEL_RISE: Record<EntityKind, number> = {
  server: 24,
  balancer: 24,
  clients: 52,
  function: 24,
};

const ICONS: Partial<Record<EntityKind, React.ReactNode>> = {
  server: (
    <>
      <rect x="-11" y="-10" width="22" height="8.5" rx="2.2" />
      <rect x="-11" y="1.5" width="22" height="8.5" rx="2.2" />
      <path className={styles.dots} d="M-6.5 -5.75h.01M-6.5 5.75h.01" />
      <path d="M1 -5.75h5.5M1 5.75h5.5" />
    </>
  ),
  balancer: (
    <>
      <path d="M-12 0H-3M-3 0L8 -8M-3 0H8M-3 0L8 8" />
      <path d="M5 -11l4 3-4 3M5 5l4 3-4 3" />
    </>
  ),
  // Code that runs on demand.
  function: <path d="M3 -12L-8 2H-1L-3 12L8 -3H1Z" />,
};

/** Gradients, filters, markers and the floor grid: they never change. */
const Backdrop = memo(function Backdrop({
  prefix,
  width,
  height,
}: {
  prefix: string;
  width: number;
  height: number;
}) {
  const center = `${width / 2} ${height / 2}`;
  const uncenter = `${-width / 2} ${-height / 2}`;

  return (
    <>
      <defs>
        {COLORS.flatMap((color) =>
          ['top', 'side'].map((face) => (
            <linearGradient
              key={`${color}-${face}`}
              id={`${prefix}${color}-${face}`}
              x1="0"
              y1="0"
              // Top faces are lit diagonally, side faces from above.
              x2={face === 'top' ? '0.35' : '0'}
              y2="1"
            >
              <stop offset="0" style={{ stopColor: `var(--color-diagram-${color}-${face}-from)` }} />
              <stop offset="1" style={{ stopColor: `var(--color-diagram-${color}-${face}-to)` }} />
            </linearGradient>
          )),
        )}
        <filter id={`${prefix}blur`} x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="6.5" />
        </filter>
        <filter id={`${prefix}halo`} x="-40%" y="-40%" width="180%" height="180%">
          <feGaussianBlur stdDeviation="9" />
        </filter>
        {['arrow', 'arrow-broken'].map((name) => (
          <marker
            key={name}
            id={`${prefix}${name}`}
            viewBox="0 0 10 10"
            refX="8.6"
            refY="5"
            markerWidth="5.2"
            markerHeight="5.2"
            orient="auto-start-reverse"
            markerUnits="strokeWidth"
          >
            <path
              className={name === 'arrow' ? styles.arrow : styles.brokenArrow}
              d="M1,1.2 L9,5 L1,8.8 Z"
            />
          </marker>
        ))}
        <pattern
          id={`${prefix}grid`}
          patternUnits="userSpaceOnUse"
          x="0"
          y="-7"
          width="28"
          height="14"
        >
          <path className={styles.gridCell} d="M0 7 L14 0 L28 7 L14 14 Z" />
        </pattern>
        <radialGradient
          id={`${prefix}fade`}
          gradientUnits="userSpaceOnUse"
          cx={width / 2}
          cy={height / 2}
          r="340"
          gradientTransform={`translate(${center}) scale(1 0.6) translate(${uncenter})`}
        >
          <stop className={styles.maskStop} offset="0" />
          <stop className={styles.maskStop} offset=".42" stopOpacity=".92" />
          <stop className={styles.maskStop} offset=".78" stopOpacity=".35" />
          <stop className={styles.maskStop} offset="1" stopOpacity="0" />
        </radialGradient>
        <mask
          id={`${prefix}mask`}
          maskUnits="userSpaceOnUse"
          x="0"
          y="0"
          width={width}
          height={height}
        >
          <rect width={width} height={height} fill={`url(#${prefix}fade)`} />
        </mask>
      </defs>
      <rect
        width={width}
        height={height}
        fill={`url(#${prefix}grid)`}
        mask={`url(#${prefix}mask)`}
      />
    </>
  );
});

function Entity({
  definition,
  frame,
  prefix,
}: {
  definition: EntityDefinition;
  frame: EntityFrame;
  prefix: string;
}) {
  const { kind, label, position, size, compactLabelShift } = definition;
  const [x, y] = position;
  const [width, height, depth] = size;
  const shape = block(position, width, height, depth);
  const color = PALETTE[kind];
  const icon = ICONS[kind];

  return (
    <g transform={`translate(0 ${frame.offsetY})`} opacity={frame.opacity}>
      <path
        className={styles.shadow}
        d={shape.shadow}
        transform="translate(0 9)"
        filter={`url(#${prefix}blur)`}
      />
      {frame.glow > 0 && (
        <path
          className={styles.glow}
          d={block(position, width + 8, height + 4, 0).top}
          opacity={frame.glow}
          filter={`url(#${prefix}halo)`}
        />
      )}
      <path d={shape.left} fill={`url(#${prefix}${color}-side)`} />
      <path d={shape.right} fill={`url(#${prefix}${color}-side)`} />
      <path className={styles.shade} d={shape.right} />
      <path d={shape.top} fill={`url(#${prefix}${color}-top)`} />
      <path className={styles.highlight} d={shape.highlight} />
      <path className={styles.edge} d={shape.edges} />
      <path className={styles.outline} d={shape.outline} />
      {frame.overload > 0 && (
        <path className={styles.glow} d={shape.top} opacity={frame.overload} />
      )}
      {frame.outage > 0 && (
        <path className={styles.outage} d={shape.top} opacity={frame.outage * 0.5} />
      )}
      {icon && (
        <g className={styles.icon} transform={`translate(${x} ${y - 48}) scale(.85)`}>
          {icon}
        </g>
      )}
      {frame.outage > 0 && (
        <path
          className={styles.cross}
          d={`M${x - 10} ${y - 5}L${x + 10} ${y + 5}M${x + 10} ${y - 5}L${x - 10} ${y + 5}`}
          opacity={frame.outage}
        />
      )}
      <text
        className={compactLabelShift ? `${styles.label} ${styles.shifted}` : styles.label}
        style={
          compactLabelShift
            ? ({ '--label-shift': `${compactLabelShift}px` } as CSSProperties)
            : undefined
        }
        x={x}
        y={y - LABEL_RISE[kind]}
      >
        {label}
      </text>
    </g>
  );
}

const People = memo(function People({ people }: Pick<DiagramDefinition, 'people'>) {
  return (
    <>
      {people?.map(({ position: [x, y], color }) => (
        <g key={`${x} ${y}`} transform={`translate(${x} ${y}) scale(1.3)`}>
          <ellipse className={styles.foot} rx="5.6" ry="2.8" />
          <path
            className={styles.person}
            style={{ fill: `var(--color-diagram-person-${color})` }}
            d="M-4.4 0V-5Q-4.4-11 0-11Q4.4-11 4.4-5V0Z"
          />
          <circle className={`${styles.person} ${styles.head}`} cy="-15" r="3.6" />
        </g>
      ))}
    </>
  );
});

/** A request or a reply; the shape tells apart what the reply carries. */
function Packet({ reply, mark, tone }: PacketFrame) {
  if (tone === 'degraded') {
    return <path className={styles.degraded} data-tone={tone} d="M0 -6.5L6.5 0L0 6.5L-6.5 0Z" />;
  }
  const className = tone ? styles.error : reply ? styles.reply : styles.request;
  if (mark === undefined) return <circle className={className} data-tone={tone} r="4.3" />;

  return (
    <g className={styles.marked}>
      <circle className={className} data-tone={tone} r="8" />
      <text className={styles.mark}>{mark}</text>
    </g>
  );
}

/** State of the circuit breaker, with the share left of its wait while open. */
function Circuit({
  circuit: { status, x, y, wait },
  names,
}: {
  circuit: CircuitFrame;
  names: NonNullable<DiagramDefinition['calls']>['circuit'];
}) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <g className={styles.circuit} data-circuit={status}>
        <rect x="-52" y="-20" width="104" height="40" rx="9" />
        <text className={styles.circuitName} y="-9">
          {names.badge}
        </text>
        <text className={styles.circuitState} y="7">
          {names[status]}
        </text>
        {wait > 0 && <path className={styles.circuitWait} d={`M-42 16h${84 * wait}`} />}
      </g>
    </g>
  );
}

interface Props {
  definition: DiagramDefinition;
  frame: DiagramFrame;
}

export default function DiagramScene({ definition, frame }: Props) {
  const { id, label, size, compactCrop, links, entities, people } = definition;
  const prefix = `${id}-`;
  const geometry = getLinkGeometry(definition);
  // On narrow screens the drawing is enlarged and its empty margins cut off.
  const crop = compactCrop
    ? ({
        '--compact-width': `${(size.width / compactCrop.width) * 100}%`,
        '--compact-offset': `${(-compactCrop.x / compactCrop.width) * 100}%`,
      } as CSSProperties)
    : undefined;

  return (
    <div className={styles.scene} style={crop}>
      <svg
        className={styles.drawing}
        viewBox={`0 0 ${size.width} ${size.height}`}
        role="img"
        aria-label={label}
      >
        <Backdrop prefix={prefix} width={size.width} height={size.height} />
        {links.map((link, index) => {
          const { opacity, broken, probing } = frame.links[index]!;

          return (
            <path
              key={link.id}
              className={broken ? styles.broken : probing ? styles.probing : styles.link}
              d={geometry.get(link.id)!.d}
              opacity={opacity}
              markerEnd={`url(#${prefix}${broken ? 'arrow-broken' : 'arrow'})`}
            />
          );
        })}
        {entities.map((entity, index) => (
          <Entity
            key={entity.id}
            definition={entity}
            frame={frame.entities[index]!}
            prefix={prefix}
          />
        ))}
        <People people={people} />
        {frame.circuit && <Circuit circuit={frame.circuit} names={definition.calls!.circuit} />}
        {frame.packets.map((packet) => (
          <g
            key={packet.id}
            data-packet=""
            transform={`translate(${packet.x} ${packet.y})`}
            opacity={packet.hidden ? 0 : 1}
          >
            <Packet {...packet} />
          </g>
        ))}
        {frame.bursts.map((burst) => (
          <g
            key={burst.id}
            transform={`translate(${burst.x} ${burst.y}) scale(${burst.scale})`}
            opacity={burst.opacity}
          >
            {burst.kind === 'ok' ? (
              <circle className={styles.ok} r="4.3" />
            ) : burst.kind === 'degraded' ? (
              <path className={styles.reduced} d="M0 -6L6 0L0 6L-6 0Z" />
            ) : (
              <>
                <circle className={styles.fail} r="5" />
                <path className={styles.failCross} d="M-3.6,-3.6 L3.6,3.6 M3.6,-3.6 L-3.6,3.6" />
              </>
            )}
          </g>
        ))}
      </svg>
    </div>
  );
}

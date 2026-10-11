"use client";

import { forwardRef } from "react";
import type { Geometry } from "./layout";
import type { Focus, Trace } from "./graph";
import styles from "./Diagram.module.css";

/* ============================================================================
   DIAGRAM

   Draws a Geometry and reports what the visitor points at. Edges sit under
   nodes so connections tuck behind the boxes; each edge is a dim base path
   the dossier strokes in on open, a wide invisible hit path (a 1.5 px line
   is too thin to hover), and a group the packet beads live in (usePackets).

   `data-anim` names what the dossier's open timeline animates. Tracing dims
   an INNER group, never the animated one: GSAP leaves an inline opacity on
   the animated element, which would beat any CSS rule.
   ========================================================================= */

type Props = {
  geometry: Geometry;
  label: string;
  trace: Trace | null;
  pinned: Focus | null;
  /** The inspector, which describes whatever has focus. */
  describedBy: string;
  /** Pointer or keyboard focus arriving (or leaving, with null). */
  onHover: (focus: Focus | null) => void;
  /** Click, tap, Enter or Space. */
  onPin: (focus: Focus) => void;
  /** A click on the diagram's own background. */
  onBackground: () => void;
  /** The walkthrough is playing: the view may zoom, so its edges feather. */
  walking: boolean;
};

/** Tagged beads for the walkthrough: enough for its widest fan-out. */
const TAGS = 3;

const isTouch = (e: React.PointerEvent) => e.pointerType === "touch";

export const Diagram = forwardRef<SVGSVGElement, Props>(function Diagram(
  {
    geometry: g,
    label,
    trace,
    pinned,
    describedBy,
    onHover,
    onPin,
    onBackground,
    walking,
  },
  ref,
) {
  const pinnedNode = pinned?.kind === "node" ? pinned.id : null;
  const pinnedEdge = pinned?.kind === "edge" ? pinned.key : null;

  return (
    <svg
      ref={ref}
      className={g.vertical ? styles.down : styles.across}
      viewBox={`0 0 ${g.width} ${g.height}`}
      preserveAspectRatio="xMidYMid meet"
      role="group"
      aria-label={label}
      data-tracing={trace ? "" : undefined}
      data-walking={walking ? "" : undefined}
      onClick={(e) => {
        if (e.target === e.currentTarget) onBackground();
      }}
    >
      <defs>
        {/* userSpaceOnUse is required, not stylistic: the default bounding
            box is zero-width on a straight vertical edge, and a gradient
            stroke on a degenerate box paints nothing. Down the page the ramp
            runs top to bottom, the way the flow reads there. */}
        <linearGradient
          id="dossier-edge"
          gradientUnits="userSpaceOnUse"
          x1="0"
          y1="0"
          x2={g.vertical ? 0 : g.width}
          y2={g.vertical ? g.height : 0}
        >
          {/* Tokens via style: a var() in the stop-color attribute is ignored. */}
          <stop offset="0%" style={{ stopColor: "var(--c-accent-3)" }} />
          <stop offset="55%" style={{ stopColor: "var(--c-accent)" }} />
          <stop offset="100%" style={{ stopColor: "var(--c-ink-3)" }} />
        </linearGradient>
      </defs>

      {/* The walkthrough's camera moves this group; everything drawn lives in it. */}
      <g data-camera>
        {g.lanes.map((lane) => (
          <g key={lane.label} data-anim="lane" className={styles.lane}>
            <text
              x={lane.x}
              y={lane.y}
              textAnchor={lane.anchor}
              className={styles.laneLabel}
            >
              {lane.label}
            </text>
            {lane.rule && <line {...lane.rule} className={styles.laneRule} />}
          </g>
        ))}

        {g.edges.map((edge) => {
          const tier = trace?.edges[edge.key];
          const focus: Focus = { kind: "edge", key: edge.key };
          return (
            <g
              key={edge.key}
              className={styles.edge}
              data-trace={tier}
              data-feedback={edge.feedback ? "" : undefined}
              data-pinned={pinnedEdge === edge.key ? "" : undefined}
            >
              <path
                d={edge.d}
                data-anim="edge"
                data-edge-path={edge.key}
                data-feedback={edge.feedback ? "" : undefined}
                className={styles.edgeBase}
              />
              <path d={edge.d} className={styles.edgeLit} />
              <path
                d={edge.d}
                className={styles.edgeHit}
                data-edge-hit={edge.key}
                onPointerEnter={(e) => !isTouch(e) && onHover(focus)}
                onPointerLeave={(e) => !isTouch(e) && onHover(null)}
                onClick={() => onPin(focus)}
              />
              <g data-anim="packet">
                <g data-beads={edge.key} className={styles.beads} />
              </g>
              {edge.label && (
                <text x={edge.lx} y={edge.ly} className={styles.edgeLabel}>
                  {edge.label}
                </text>
              )}
            </g>
          );
        })}

        {g.nodes.map((node) => {
          const left = node.x - node.w / 2;
          const focus: Focus = { kind: "node", id: node.id };
          const isPinned = pinnedNode === node.id;
          return (
            <g key={node.id} data-anim="node" data-node-id={node.id}>
              <g
                className={styles.node}
                data-kind={node.kind}
                data-trace={trace?.nodes[node.id]}
                data-pinned={isPinned ? "" : undefined}
                role="button"
                tabIndex={0}
                aria-pressed={isPinned}
                aria-label={`${node.label}${node.sub ? `, ${node.sub}` : ""}. ${node.kind}.`}
                onPointerEnter={(e) => !isTouch(e) && onHover(focus)}
                onPointerLeave={(e) => !isTouch(e) && onHover(null)}
                aria-describedby={describedBy}
                // Keyboard focus only: a tap also focuses, and would hold the sheet open.
                onFocus={(e) =>
                  e.currentTarget.matches(":focus-visible") && onHover(focus)
                }
                onBlur={() => onHover(null)}
                onClick={() => onPin(focus)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onPin(focus);
                  }
                }}
              >
                <rect
                  x={left}
                  y={node.y}
                  width={node.w}
                  height={node.h}
                  rx={10}
                  className={styles.nodeBox}
                />
                {/* Flashes when a packet lands here (useLive). */}
                <rect
                  x={left}
                  y={node.y}
                  width={node.w}
                  height={node.h}
                  rx={10}
                  className={styles.nodePulse}
                  data-pulse={node.id}
                  opacity={0}
                />
                <rect
                  x={left}
                  y={node.y}
                  width={3}
                  height={node.h}
                  className={styles.nodeAccent}
                />
                <text
                  x={left + 18}
                  y={node.y + (node.sub ? g.text.label : g.text.labelSolo)}
                  className={styles.nodeLabel}
                >
                  {node.label}
                </text>
                {node.sub && (
                  <text
                    x={left + 18}
                    y={node.y + g.text.sub}
                    className={styles.nodeSub}
                  >
                    {node.sub}
                  </text>
                )}
                {node.live && node.strip && (
                  <g
                    className={styles.live}
                    data-live={node.live}
                    data-node={node.id}
                    data-x={node.strip.x}
                    data-y={node.strip.y}
                    data-w={node.strip.w}
                    data-h={node.strip.h}
                  />
                )}
              </g>
            </g>
          );
        })}

        <g className={styles.tags} aria-hidden="true">
          {Array.from({ length: TAGS }, (_, i) => (
            <g key={i} data-tag={i} opacity={0}>
              <circle r={10} className={styles.tagRing} />
              <circle r={5} className={styles.tagBody} />
              <circle r={1.6} cx={-1.4} cy={-1.8} className={styles.tagGlint} />
              {i === 0 && (
                <text y={-17} className={styles.tagLabel} data-tag-label />
              )}
            </g>
          ))}
        </g>
      </g>
    </svg>
  );
});

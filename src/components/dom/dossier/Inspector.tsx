'use client';

import { forwardRef } from 'react';
import type { Architecture } from '@/config/content';
import { edgeKey, neighbours, type Focus, type Link } from './graph';
import styles from './Inspector.module.css';

/* ============================================================================
   INSPECTOR

   What the thing in hand is. A node shows its kind, name, what it does and
   its direct wiring; an edge shows where it runs and, where the project
   gives one, an illustrative message (marked as a sample: it is not data).

   Desktop: a frost card beside the node, placed by the dossier (it owns the
   measurements). Phones: a sheet from the bottom, opened by a tap.
   ========================================================================= */

type Props = {
  id: string;
  arch: Architecture;
  /** What to show. Kept after the hover ends so the card fades out whole. */
  focus: Focus | null;
  open: boolean;
  sheet: boolean;
  onDismiss: () => void;
};

function Links({ title, links }: { title: string; links: Link[] }) {
  if (links.length === 0) return null;
  return (
    <div className={styles.links}>
      <span className={`u-mono ${styles.linksTitle}`}>{title}</span>
      <ul className={styles.linkList}>
        {links.map((link) => (
          <li key={link.node.id} className={styles.link} data-feedback={link.feedback ? '' : undefined}>
            <span className={styles.linkName}>{link.node.label}</span>
            {link.label && <span className={styles.linkVia}>{link.label}</span>}
          </li>
        ))}
      </ul>
    </div>
  );
}

export const Inspector = forwardRef<HTMLDivElement, Props>(function Inspector(
  { id, arch, focus, open, sheet, onDismiss },
  ref,
) {
  let body: React.ReactNode = null;

  if (focus?.kind === 'node') {
    const node = arch.nodes.find((n) => n.id === focus.id);
    if (node) {
      const { inputs, outputs } = neighbours(arch, node.id);
      body = (
        <>
          <p className={styles.kind} data-kind={node.kind}>
            <span className={styles.swatch} aria-hidden="true" />
            <span className="u-mono">{node.kind}</span>
          </p>
          <h3 className={styles.name}>{node.label}</h3>
          {node.sub && <p className={`u-mono ${styles.sub}`}>{node.sub}</p>}
          {node.detail && <p className={styles.detail}>{node.detail}</p>}
          <div className={styles.wiring}>
            <Links title="From" links={inputs} />
            <Links title="To" links={outputs} />
          </div>
        </>
      );
    }
  } else if (focus?.kind === 'edge') {
    const edge = arch.edges.find((e) => edgeKey(e) === focus.key);
    const from = edge && arch.nodes.find((n) => n.id === edge.from);
    const to = edge && arch.nodes.find((n) => n.id === edge.to);
    if (edge && from && to) {
      body = (
        <>
          <p className={styles.kind}>
            <span className="u-mono">{edge.feedback ? 'feedback' : 'flow'}</span>
          </p>
          <h3 className={styles.name}>
            {from.label}
            <span className={styles.arrow} aria-label="to">
              {' '}
              <svg viewBox="0 0 16 10" aria-hidden="true">
                <path d="M1 5 H14 M10 1.5 L14 5 L10 8.5" />
              </svg>{' '}
            </span>
            {to.label}
          </h3>
          {edge.label && <p className={`u-mono ${styles.sub}`}>{edge.label}</p>}
          {edge.payload && (
            <div className={styles.payload}>
              <span className={`u-mono ${styles.linksTitle}`}>Sample message</span>
              <code className={styles.code}>{edge.payload}</code>
            </div>
          )}
        </>
      );
    }
  }

  return (
    <div
      ref={ref}
      id={id}
      className={sheet ? styles.sheet : styles.card}
      data-open={open && body ? '' : undefined}
      aria-hidden={open && body ? undefined : true}
    >
      {sheet && body && (
        <button type="button" className={styles.dismiss} onClick={onDismiss} aria-label="Close details">
          <svg viewBox="0 0 16 16" aria-hidden="true">
            <path d="M4 4 L12 12 M12 4 L4 12" />
          </svg>
        </button>
      )}
      {body}
    </div>
  );
});

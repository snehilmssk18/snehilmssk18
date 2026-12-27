/* ============================================================================
   CONTENT — the only file you need to edit to make this portfolio yours.
   Every string, project, architecture graph and link the site renders comes
   from here. Nothing below this file's export is hardcoded in a component.
   ========================================================================= */

/* --- Architecture graph model -------------------------------------------
   Nodes are placed on a lane/row grid, not in pixels. The dossier computes
   real coordinates from `col` and `row`, so adding a node never requires
   re-laying-out the diagram by hand.
   ---------------------------------------------------------------------- */

export type NodeKind = 'source' | 'core' | 'model' | 'store' | 'sink';

/** A small simulated readout drawn inside a node (dossier/live). Motion
    that shows what the part does; never real data or a performance claim. */
export type LiveKind =
  | 'ticks'
  | 'sync'
  | 'bytes'
  | 'ladder'
  | 'spark'
  | 'band'
  | 'gauge'
  | 'quote'
  | 'acks'
  | 'counter'
  | 'prompt'
  | 'dial'
  | 'route'
  | 'context'
  | 'tokens'
  | 'registry'
  | 'bars'
  | 'prices'
  | 'beta'
  | 'curve'
  | 'stroke'
  | 'echo'
  | 'seats'
  | 'roster'
  | 'log'
  | 'metronome'
  | 'fan';

export type ArchNode = {
  id: string;
  label: string;
  sub?: string;
  kind: NodeKind;
  col: number;
  row: number;
  /** What this part does, shown in the dossier's inspector. Drafted only
      from what the project already says; no new numbers or results. */
  detail?: string;
  live?: LiveKind;
};

export type ArchEdge = {
  from: string;
  to: string;
  label?: string;
  /** Feedback / async paths render dashed and flow in reverse. */
  feedback?: boolean;
  /** An illustrative message on this edge, shown on hover as a sample. */
  payload?: string;
};

/** One stop of the dossier's walkthrough: the view frames `focus`, a
    tagged bead travels each `flow` edge, and the caption explains it.
    Captions are drafted only from what the project already says. */
export type WalkStep = {
  focus: string[];
  flow?: [string, string][];
  caption: string;
  /** What the tagged bead is carrying (illustrative). */
  payload?: string;
};

export type Architecture = {
  lanes: string[];
  nodes: ArchNode[];
  edges: ArchEdge[];
  notes: string[];
  walkthrough?: WalkStep[];
};

/* The artefact suspended inside a project's crystal.

   `kind` selects one of the generated cores in CrystalCore.tsx. Set `model`
   to a .glb path under /public to use a real model instead — see the note in
   that file for where to source one. */
export type CoreKind = 'ladder' | 'graph' | 'ribbon';

export type Core = {
  kind: CoreKind;
  model?: string;
  /** Uniform scale applied to a loaded model so it fits inside the shard. */
  modelScale?: number;
  /** A path-traced ice crystal (art/scripts/crystal_core.py), by base path:
      '/crystals/v8' loads v8.mp4, v8.webp and v8.json. Replaces the shard. */
  plate?: string;
};

export type Project = {
  id: string;
  index: string;
  title: string;
  codename: string;
  role: string;
  year: string;
  blurb: string;
  stack: string[];
  metric?: { value: string; label: string };
  /** Telemetry strip rendered beside the crystal, Igloo-style. */
  readout: { label: string; value: string }[];
  core: Core;
  architecture: Architecture;
  href?: string;
  repo?: string;
};

export const identity = {
  name: 'SNEHIL S KUMAR',
  role: 'Software Engineer',
  /* Hero headline is split on \n — each line gets its own mask reveal. */
  headline: 'SNEHIL\nS KUMAR',
  tagline:
    'Software engineer working across low-latency systems, real-time data, and interfaces that have no right to feel this smooth.',
  /* Flipped one at a time under the name, like a split-flap clock. */
  roles: [
    'Fullstack Engineer',
    'Web3 Developer',
    'AI Engineer',
    'Quant Developer',
    'AWS Architect',
  ],
  /* Hero motto: one sentence in beats, each glitching word by word into the
     next (owner's call), then a last aside. Words are aligned by position:
     equal words hold still, only the ones that differ glitch. `mottoRest` is
     the beat shown where nothing plays (reduced motion, no JS). */
  motto: [
    'Why be a jack of all trades, master of none,',
    'when one can be',
    'Master of all trades, grandmaster at some, enlightened at one.',
    "It's the era of AI, guys!!!",
  ],
  mottoRest: 2,
  /* What the owner works on these days, worded for engineering hiring
     managers. The hero sphere becomes each one's bead sculpture in turn
     (gpgpu/heroGlyphs.ts); `glyph` picks which. Keep every line true. */
  now: {
    heading: 'These days',
    items: [
      { label: 'Reading quant papers', glyph: 'papers' },
      { label: 'Building agentic workflows', glyph: 'workflows' },
      { label: 'Designing distributed systems at scale', glyph: 'distributed' },
      { label: 'Architecting event-driven systems on AWS', glyph: 'aws' },
      { label: 'Cutting latency on hot paths', glyph: 'latency' },
      { label: 'Building low-latency trading systems', glyph: 'orderflow' },
    ],
  },
  email: 'snehilms@gmail.com',
} as const;

/* The narrative spine. Each chapter owns a slice of global scroll progress
   and a morph target for the particle field. Order here IS page order. */
export const chapters = [
  {
    id: 'intro',
    title: 'Intro',
    caption: 'Low-latency systems and the interfaces on top.',
  },
  {
    id: 'experience',
    title: 'Experience',
    caption: 'Exchanges, schedulers, realtime data: what I have built and scaled.',
  },
  {
    id: 'projects',
    title: 'Projects',
    caption: 'Three systems, end to end. Open one for its architecture.',
  },
] as const;

export type ChapterId = (typeof chapters)[number]['id'];

/* The socials stage follows the last chapter. It is a nav destination but not
   a chapter: chapter space drives the particle field, and the stage is its own
   room with its own canvas. */
export const socialsSection = { id: 'socials', title: 'Socials' } as const;

/* ============================================================================
   EXPERIENCE

   The career as a signal path. One stream of beads runs through the chapter
   and gathers, station by station, into a picture of the work: a pipeline
   pouring into a store, an order book, a vault paying out. Oldest first.

   From the resume. Every figure is verified, and every fact carries the
   company it belongs to: the first station spans two employers, and nothing
   of one is credited to the other.
   ========================================================================= */

export type ExperienceGlyph = 'pipeline' | 'book' | 'vault';

export type ExperienceStation = {
  id: string;
  /** Short span for the timeline under the stations. */
  years: string;
  companies: { name: string; role: string; period: string }[];
  /** The bead formation this station gathers into. */
  glyph: ExperienceGlyph;
  /** The headline figure, counted up as the station arrives. */
  /** A number counts up with the scroll; a word (no prefix or suffix) is
      shown as it is, for a station whose result is not a figure. */
  metric: { prefix: string; value: number | string; suffix: string; label: string };
  facts: { text: string; from?: string }[];
  /** Small labels pinned to the formation, so it reads without a legend.
      `anchor` names a point the formation defines (gpgpu/careerGlyphs.ts). */
  marks: { anchor: string; text: string }[];
  /** The order book's price column: illustrative levels, not market data. */
  ladder?: { bestAsk: number; bestBid: number; tick: number; decimals: number };
};

export const experience: ExperienceStation[] = [
  {
    id: 'yield3',
    years: '2022–24',
    companies: [
      { name: 'Yield3', role: 'Software Developer', period: 'Jun 2023 – Jan 2024' },
      { name: 'Propellyr Chaintech', role: 'Software Development Intern', period: 'Jul – Sep 2022' },
    ],
    glyph: 'pipeline',
    metric: {
      prefix: '+',
      value: 200,
      suffix: '%',
      label: 'Faster ingestion and insight from a streaming ETL pipeline at Yield3',
    },
    facts: [
      {
        from: 'Propellyr',
        text: 'Event-driven ingestion of millions of daily on-chain and off-chain events, with near-zero dropped',
      },
      {
        from: 'Yield3',
        text: 'LLM inference on Kubernetes with Trino and DuckDB: concurrent OLAP query latency down 75%',
      },
      {
        from: 'Yield3',
        text: 'An agentic LLM analytics engine for portfolio optimisation, used in investor fundraising',
      },
    ],
    marks: [
      { anchor: 'onchain', text: 'On-chain' },
      { anchor: 'offchain', text: 'Off-chain' },
      { anchor: 'queue', text: 'RabbitMQ' },
      { anchor: 'store', text: 'Iceberg' },
    ],
  },
  {
    id: 'flint',
    years: '2024–26',
    companies: [{ name: 'Flint Labs', role: 'Fullstack Developer', period: 'Jan 2024 – Jul 2026' }],
    glyph: 'book',
    ladder: { bestAsk: 64215.0, bestBid: 64214.5, tick: 0.5, decimals: 1 },
    metric: {
      prefix: '$',
      value: 25,
      suffix: 'B+',
      label: 'Cumulative volume through the on-chain perpetuals exchange I helped scale',
    },
    facts: [
      { text: '300K+ traders on a fault-tolerant, low-latency exchange in Go and Next.js' },
      { text: 'Redis order book and batched matching engine: latency down 80%, database load down 30%' },
      { text: 'Sub-100ms WebSocket feeds for ticks, order books and P&L, with zero drift from chain' },
    ],
    marks: [
      { anchor: 'asks', text: 'Asks' },
      { anchor: 'spread', text: 'Spread' },
      { anchor: 'bids', text: 'Bids' },
    ],
  },
  {
    id: 'scrypt',
    years: '2026–',
    companies: [{ name: 'Scrypt', role: 'Fullstack Engineer', period: 'Aug 2026 – present' }],
    glyph: 'vault',
    metric: {
      prefix: '',
      value: 'Optimised',
      suffix: '',
      label: 'Rebate and commission payouts, analysed and automated end to end',
    },
    facts: [
      { text: 'An enterprise platform for decentralised asset management, owned from ambiguous brief to production' },
      { text: 'Institutional clients investing digital assets securely' },
      { text: 'CRM integration that turned days of reconciliation into transparent, automatic earnings tracking' },
    ],
    marks: [
      { anchor: 'custody', text: 'Custody' },
      { anchor: 'payouts', text: 'Payouts' },
    ],
  },
];

/* ============================================================================
   PROJECTS

   Each one is a crystal in the archive. `readout` drives the HUD strip beside
   the shard; `architecture` drives the dossier diagram behind it.
   ========================================================================= */

export const projects: Project[] = [
  {
    id: 'market-maker',
    index: '01',
    title: 'Market Making Engine',
    codename: 'ARCHIVE_CO_01',
    role: 'Systems Engineer',
    year: '2026',
    blurb:
      'A low-latency algorithmic trading and market making engine in Rust. Multiple strategies drive dynamic spread adjustment and inventory risk management across prediction and spot markets, quoting continuously off a lock-free order book.',
    stack: ['Rust', 'WebSocket', 'Lock-free', 'FIX', 'Tokio'],
    metric: { value: 'μs', label: 'Quote loop budget' },
    readout: [
      { label: 'LANG', value: 'RUST' },
      { label: 'VENUE', value: 'SPOT + PRED' },
      { label: 'D', value: '01.2026' },
    ],
    core: { kind: 'ladder', plate: '/crystals/v8' },
    architecture: {
      lanes: ['INGEST', 'BOOK', 'STRATEGY', 'EXECUTION'],
      nodes: [
        { id: 'ws', label: 'Venue Feed', sub: 'streaming L2', kind: 'source', col: 0, row: 0, detail: 'Streams level-2 depth from the venue over WebSocket.', live: 'ticks' },
        { id: 'snap', label: 'REST Snapshot', sub: 'resync on gap', kind: 'source', col: 0, row: 2, detail: 'Fetched when the feed reports a gap, so the book can be rebuilt from a known state.', live: 'sync' },
        { id: 'handler', label: 'Feed Handler', sub: 'zero-copy parse', kind: 'core', col: 1, row: 0, detail: 'Parses each update without copying it and applies it to the book.', live: 'bytes' },
        { id: 'book', label: 'L2 Order Book', sub: 'lock-free', kind: 'store', col: 1, row: 2, detail: 'Updates are applied in place, and strategy reads a consistent snapshot without locking the writer.', live: 'ladder' },
        { id: 'signal', label: 'Signal Engine', sub: 'microprice · imbalance', kind: 'core', col: 2, row: 0, detail: 'Reads the book for its signals: microprice and order-book imbalance.', live: 'spark' },
        { id: 'spread', label: 'Spread Model', sub: 'dynamic adjustment', kind: 'model', col: 2, row: 1, detail: 'Adjusts the quoted spread dynamically from the state of the book.', live: 'band' },
        { id: 'inv', label: 'Inventory Risk', sub: 'skew + hard limits', kind: 'model', col: 2, row: 2, detail: 'Skews quotes against the current position and holds hard limits.', live: 'gauge' },
        { id: 'quote', label: 'Quote Engine', sub: 'two-sided', kind: 'core', col: 3, row: 0, detail: 'Combines signal, spread and inventory skew into a two-sided quote. The quote loop never allocates.', live: 'quote' },
        { id: 'gw', label: 'Order Gateway', sub: 'ack + reconcile', kind: 'sink', col: 3, row: 1, detail: 'Places and cancels orders, and reconciles them against the venue\'s acks.', live: 'acks' },
        { id: 'pos', label: 'Position Store', sub: 'fills · exposure', kind: 'store', col: 3, row: 2, detail: 'Records fills and the exposure they leave, and feeds that exposure back to inventory risk.', live: 'counter' },
      ],
      edges: [
        { from: 'ws', to: 'handler', payload: '{ seq: 48213, bid: [101.24, 3], ask: [101.26, 5] }' },
        { from: 'snap', to: 'handler', payload: '{ snapshot, seq: 48190 }' },
        { from: 'handler', to: 'book', label: 'apply', payload: 'bid 101.24 → 3' },
        { from: 'book', to: 'signal', payload: 'snapshot @ seq 48213' },
        { from: 'book', to: 'spread', payload: 'snapshot @ seq 48213' },
        { from: 'signal', to: 'quote', payload: '{ microprice: 101.251, imbalance: +0.18 }' },
        { from: 'spread', to: 'quote', payload: '{ half_spread: 0.02 }' },
        { from: 'inv', to: 'quote', label: 'skew', payload: '{ position: +12, skew: −0.01 }' },
        { from: 'quote', to: 'gw', label: 'place / cancel', payload: 'place bid 101.23 × 2 · ask 101.27 × 2' },
        { from: 'gw', to: 'pos', label: 'fills', payload: 'fill bid 101.23 × 2' },
        { from: 'pos', to: 'inv', feedback: true, label: 'exposure', payload: '{ position: +14 }' },
      ],
      notes: [
        'The quote loop never allocates. Book updates are applied in place and strategy reads a consistent snapshot without locking the writer.',
        'Inventory feeds back into quoting as a skew term, so the engine leans against its own position instead of accumulating it.',
      ],
      walkthrough: [
        {
          focus: ['ws', 'handler'],
          flow: [['ws', 'handler']],
          caption: 'A level-2 update arrives on the venue’s WebSocket stream.',
          payload: '{ seq: 48213, bid: [101.24, 3] }',
        },
        {
          focus: ['handler', 'book', 'snap'],
          flow: [['handler', 'book']],
          caption:
            'The feed handler parses it without copying and applies it to the book in place. If the feed ever skips a sequence number, a REST snapshot resyncs the book.',
          payload: 'bid 101.24 → 3',
        },
        {
          focus: ['book', 'signal', 'spread'],
          flow: [
            ['book', 'signal'],
            ['book', 'spread'],
          ],
          caption:
            'Strategy reads a consistent snapshot of the book without locking the writer. The signal engine takes microprice and imbalance from it; the spread model sets the width.',
        },
        {
          focus: ['signal', 'spread', 'inv', 'quote'],
          flow: [
            ['signal', 'quote'],
            ['spread', 'quote'],
            ['inv', 'quote'],
          ],
          caption:
            'The quote engine combines them with the inventory skew into a two-sided quote. The quote loop never allocates.',
        },
        {
          focus: ['quote', 'gw'],
          flow: [['quote', 'gw']],
          caption: 'The order gateway places and cancels orders, and reconciles them against the venue’s acks.',
          payload: 'place bid 101.23 × 2 · ask 101.27 × 2',
        },
        {
          focus: ['gw', 'pos'],
          flow: [['gw', 'pos']],
          caption: 'Fills land in the position store.',
          payload: 'fill bid 101.23 × 2',
        },
        {
          focus: ['pos', 'inv', 'quote'],
          flow: [['pos', 'inv']],
          caption:
            'Exposure feeds back into quoting as a skew term, so the engine leans against its own position instead of accumulating it.',
          payload: '{ position: +14 }',
        },
      ],
    },
    href: '#',
    repo: '#',
  },
  {
    id: 'portfolio-ai',
    index: '02',
    title: 'AI Portfolio Manager',
    codename: 'ARCHIVE_CO_02',
    role: 'Full-stack Engineer',
    year: '2023',
    blurb:
      'An LLM-driven portfolio assistant that optimises stock and crypto allocations against CAPM and Efficient Frontier models, then explains itself. Recommendations are conditioned on the user’s risk appetite, diversification and stated financial goals.',
    stack: ['Python', 'LangChain', 'GPT-3.5', 'Streamlit', 'NumPy'],
    metric: { value: 'CAPM', label: 'Allocation basis' },
    readout: [
      { label: 'LANG', value: 'PYTHON' },
      { label: 'MODEL', value: 'GPT-3.5' },
      { label: 'D', value: '07.2023' },
    ],
    core: { kind: 'graph', plate: '/crystals/orrery' },
    architecture: {
      lanes: ['INTERFACE', 'ORCHESTRATION', 'REASONING', 'QUANT'],
      nodes: [
        { id: 'ui', label: 'Streamlit UI', sub: 'chat + charts', kind: 'source', col: 0, row: 0, detail: 'Where the user talks to the assistant and reads the charts.', live: 'prompt' },
        { id: 'profile', label: 'Risk Profiler', sub: 'appetite · horizon', kind: 'core', col: 0, row: 2, detail: 'Captures risk appetite and horizon. They reach the optimiser as hard constraints, not prompt suggestions.', live: 'dial' },
        { id: 'agent', label: 'LangChain Agent', sub: 'tool routing', kind: 'core', col: 1, row: 0, detail: 'Routes each request to the model or to a quant tool.', live: 'route' },
        { id: 'mem', label: 'Session Memory', sub: 'context window', kind: 'store', col: 1, row: 2, detail: 'Keeps the conversation\'s context and hands it back to the agent.', live: 'context' },
        { id: 'llm', label: 'GPT-3.5', sub: 'reasoning + narrative', kind: 'model', col: 2, row: 0, detail: 'Interprets requests and writes the explanation. It never invents a number.', live: 'tokens' },
        { id: 'tools', label: 'Tool Registry', sub: 'typed signatures', kind: 'core', col: 2, row: 1, detail: 'Exposes the quant tools to the agent through typed signatures.', live: 'registry' },
        { id: 'report', label: 'Allocation Report', sub: 'weights + rationale', kind: 'sink', col: 2, row: 2, detail: 'Every weight comes from the quant tools; the model\'s rationale sits beside them.', live: 'bars' },
        { id: 'md', label: 'Market Data', sub: 'prices · returns', kind: 'store', col: 3, row: 0, detail: 'The prices and returns the quant models run on.', live: 'prices' },
        { id: 'capm', label: 'CAPM Allocator', sub: 'beta · expected return', kind: 'model', col: 3, row: 1, detail: 'Estimates each asset\'s beta and expected return.', live: 'beta' },
        { id: 'ef', label: 'Efficient Frontier', sub: 'mean-variance', kind: 'model', col: 3, row: 2, detail: 'Mean-variance optimisation of the allocation.', live: 'curve' },
      ],
      edges: [
        { from: 'ui', to: 'agent', payload: '“Rebalance for five years”' },
        { from: 'profile', to: 'agent', label: 'constraints', payload: '{ risk: 3, horizon: \'5y\' }' },
        { from: 'agent', to: 'llm', payload: 'interpret the request in context' },
        { from: 'agent', to: 'tools', payload: 'call: CAPM Allocator, Efficient Frontier' },
        { from: 'tools', to: 'md', payload: 'prices + returns, five assets' },
        { from: 'tools', to: 'capm', payload: '{ assets: 5, horizon: \'5y\' }' },
        { from: 'tools', to: 'ef', payload: '{ assets: 5, risk: 3 }' },
        { from: 'capm', to: 'report', payload: '{ expected_return, beta } per asset' },
        { from: 'ef', to: 'report', payload: 'weights on the frontier' },
        { from: 'llm', to: 'report', label: 'rationale', payload: 'the explanation, without numbers of its own' },
        { from: 'mem', to: 'agent', feedback: true, payload: 'the session so far' },
      ],
      notes: [
        'The model never invents a number. Every weight in the report comes from the quant tools; the LLM is restricted to routing, interpretation and explanation.',
        'Risk profile enters as a hard constraint on the optimiser, not as a prompt suggestion.',
      ],
      walkthrough: [
        {
          focus: ['ui', 'profile', 'agent'],
          flow: [
            ['ui', 'agent'],
            ['profile', 'agent'],
          ],
          caption: 'A request comes in from the Streamlit chat. The risk profile travels with it as constraints.',
          payload: '“Rebalance for five years”',
        },
        {
          focus: ['agent', 'mem'],
          flow: [['mem', 'agent']],
          caption: 'The LangChain agent picks up the session’s context from memory.',
        },
        {
          focus: ['agent', 'llm', 'tools'],
          flow: [
            ['agent', 'llm'],
            ['agent', 'tools'],
          ],
          caption: 'It routes the work: interpretation to GPT-3.5, numbers to the quant tools through typed signatures.',
        },
        {
          focus: ['tools', 'md', 'capm', 'ef'],
          flow: [
            ['tools', 'md'],
            ['tools', 'capm'],
            ['tools', 'ef'],
          ],
          caption:
            'The tools read prices and returns and run the CAPM and mean-variance models. Risk enters the optimiser as a hard constraint, not a prompt suggestion.',
        },
        {
          focus: ['capm', 'ef', 'report'],
          flow: [
            ['capm', 'report'],
            ['ef', 'report'],
          ],
          caption: 'Every weight in the report comes from the quant tools.',
        },
        {
          focus: ['llm', 'report'],
          flow: [['llm', 'report']],
          caption:
            'The model adds the rationale. It never invents a number: it is restricted to routing, interpretation and explanation.',
        },
      ],
    },
    href: '#',
    repo: '#',
  },
  {
    id: 'scribl',
    index: '03',
    title: 'Realtime Scribl',
    codename: 'ARCHIVE_CO_03',
    role: 'Full-stack Engineer',
    year: '2023',
    blurb:
      'A multiplayer drawing game streaming the host’s strokes to every player in the room over WebSockets. Serialization, batching and tick scheduling were tuned together to cut bandwidth without pushing out the tail latency that players actually feel.',
    stack: ['Node.js', 'React', 'Express', 'WebSockets', 'Canvas'],
    metric: { value: 'tick', label: 'Fixed-rate flush' },
    readout: [
      { label: 'LANG', value: 'NODE / TS' },
      { label: 'TRANSPORT', value: 'WEBSOCKET' },
      { label: 'D', value: '02.2023' },
    ],
    core: { kind: 'ribbon', plate: '/crystals/pencil' },
    architecture: {
      lanes: ['CLIENT', 'GATEWAY', 'ROOM', 'TRANSPORT'],
      nodes: [
        { id: 'canvas', label: 'React Canvas', sub: 'pointer capture', kind: 'source', col: 0, row: 0, detail: 'Captures the host\'s strokes from the pointer.', live: 'stroke' },
        { id: 'echo', label: 'Local Echo', sub: 'draw before ack', kind: 'core', col: 0, row: 2, detail: 'Draws each stroke the moment it is made, then reconciles on the next tick.', live: 'echo' },
        { id: 'ws', label: 'WS Gateway', sub: 'Express + ws', kind: 'core', col: 1, row: 0, detail: 'The WebSocket server every player in the room connects through.', live: 'acks' },
        { id: 'join', label: 'Room Join', sub: 'handshake', kind: 'core', col: 1, row: 2, detail: 'The handshake that brings a player into a room.', live: 'seats' },
        { id: 'room', label: 'Room Manager', sub: 'host authority', kind: 'core', col: 2, row: 0, detail: 'Keeps the host authoritative over the room\'s drawing.', live: 'roster' },
        { id: 'state', label: 'Stroke State', sub: 'append-only', kind: 'store', col: 2, row: 2, detail: 'An append-only record of the room\'s strokes.', live: 'log' },
        { id: 'tick', label: 'Tick Scheduler', sub: 'fixed-rate flush', kind: 'core', col: 3, row: 0, detail: 'Flushes at a fixed rate. Batching is bounded by the tick, not by buffer size.', live: 'metronome' },
        { id: 'ser', label: 'Delta Serializer', sub: 'binary batching', kind: 'core', col: 3, row: 1, detail: 'Packs the strokes since the last tick into one binary batch.', live: 'bytes' },
        { id: 'fan', label: 'Broadcast Fanout', sub: 'per-room', kind: 'sink', col: 3, row: 2, detail: 'Sends each batch to every player in the room.', live: 'fan' },
      ],
      edges: [
        { from: 'canvas', to: 'echo', label: 'optimistic', payload: 'draw it now' },
        { from: 'canvas', to: 'ws', label: 'strokes', payload: '{ x: 412, y: 188, t: 16 }' },
        { from: 'join', to: 'ws', payload: '{ room: \'k7f2\', player: \'p4\' }' },
        { from: 'ws', to: 'room', payload: 'stroke from the host' },
        { from: 'room', to: 'state', payload: 'append stroke #312' },
        { from: 'state', to: 'tick', payload: 'strokes since the last tick' },
        { from: 'tick', to: 'ser', payload: 'flush' },
        { from: 'ser', to: 'fan', payload: 'one binary batch of deltas' },
        { from: 'fan', to: 'canvas', feedback: true, label: 'replicate', payload: 'the batch, to every player' },
      ],
      notes: [
        'Strokes render locally the moment they are drawn and reconcile on the next tick, so the host never waits on the network to see their own line.',
        'Batching is bounded by the tick, not by buffer size — bandwidth drops without letting any single frame arrive late.',
      ],
      walkthrough: [
        {
          focus: ['canvas', 'echo'],
          flow: [['canvas', 'echo']],
          caption:
            'The host draws. The stroke renders locally the moment it is drawn, so the host never waits on the network to see their own line.',
        },
        {
          focus: ['canvas', 'ws'],
          flow: [['canvas', 'ws']],
          caption: 'The stroke goes up to the WebSocket gateway.',
          payload: '{ x: 412, y: 188, t: 16 }',
        },
        {
          focus: ['join', 'ws', 'room'],
          flow: [
            ['join', 'ws'],
            ['ws', 'room'],
          ],
          caption: 'Players come in through a room handshake. The room manager keeps the host authoritative.',
        },
        {
          focus: ['room', 'state'],
          flow: [['room', 'state']],
          caption: 'Each stroke is appended to the room’s stroke state.',
          payload: 'append stroke #312',
        },
        {
          focus: ['state', 'tick', 'ser'],
          flow: [
            ['state', 'tick'],
            ['tick', 'ser'],
          ],
          caption:
            'A tick scheduler flushes at a fixed rate, and everything since the last tick is packed into one binary batch. Batching is bounded by the tick, not by buffer size.',
        },
        {
          focus: ['ser', 'fan', 'canvas'],
          flow: [
            ['ser', 'fan'],
            ['fan', 'canvas'],
          ],
          caption:
            'The batch fans out to every player in the room and replicates on their canvas. The host’s local line reconciles on the next tick.',
        },
      ],
    },
    href: '#',
    repo: '#',
  },
];

/* The socials stage. `handle` is what the stage prints under the selector.
   An entry without `href` renders as a mark on the stage but links nowhere —
   X stays that way until there is a real handle (add href + handle). */
export type Social = {
  label: string;
  handle: string;
  glyph: 'github' | 'linkedin' | 'x' | 'email';
  href?: string;
};

export const socials: readonly Social[] = [
  { label: 'GitHub', href: 'https://github.com/snehilmssk18', handle: 'snehilmssk18', glyph: 'github' },
  {
    label: 'LinkedIn',
    href: 'https://www.linkedin.com/in/snehil-s-kumar',
    handle: 'snehil-s-kumar',
    glyph: 'linkedin',
  },
  { label: 'X', handle: 'handle to come', glyph: 'x' },
  { label: 'Email', href: `mailto:${identity.email}`, handle: identity.email, glyph: 'email' },
];

export const meta = {
  title: `${identity.name} — ${identity.role}`,
  description: identity.tagline,
  url: 'https://example.com',
} as const;

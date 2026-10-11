/* ============================================================================
   AI — the toy session behind the AI Portfolio Manager's readouts.

   The prompts, weights, betas and prices are illustrative motion, not the
   project's data (the dossier says the readouts are simulated). They change
   when a packet reaches the node that would change them (useLive).
   ========================================================================= */

const ASSETS = 5;
const BETAS = 6;
const HISTORY = 32;

export type Ai = {
  prompts: string[];
  prompt: number;
  /** Risk appetite, 1 (cautious) to 5. */
  risk: number;
  horizon: string;
  weights: number[];
  prices: number[];
  betas: { b: number; r: number }[];
  /** Where the chosen allocation sits on the frontier, 0..1. */
  pick: number;
};

const dirichlet = (n: number) => {
  const raw = Array.from({ length: n }, () => 0.25 + Math.random());
  const sum = raw.reduce((a, b) => a + b, 0);
  return raw.map((v) => v / sum);
};

const betaCloud = () =>
  Array.from({ length: BETAS }, () => {
    const b = 0.4 + Math.random() * 1.4;
    return { b, r: 0.02 + b * 0.055 + (Math.random() - 0.5) * 0.03 };
  });

export function createAi(): Ai {
  const prices = [100];
  for (let i = 1; i < HISTORY; i++) prices.push(prices[i - 1] * (1 + (Math.random() - 0.48) * 0.02));
  return {
    prompts: [
      // Short enough to fit a strip: about 30 characters of 11 px mono.
      'Rebalance for five years',
      'Add some crypto exposure?',
      'Why this allocation?',
      'Lower my overall risk',
    ],
    prompt: 0,
    risk: 3,
    horizon: '5Y',
    weights: dirichlet(ASSETS),
    prices,
    betas: betaCloud(),
    pick: 0.5,
  };
}

export function nextPrompt(ai: Ai) {
  ai.prompt = (ai.prompt + 1) % ai.prompts.length;
}

export function reprofile(ai: Ai) {
  ai.risk = Math.max(1, Math.min(5, ai.risk + (Math.random() < 0.5 ? -1 : 1)));
  ai.horizon = ['3Y', '5Y', '10Y'][Math.floor(Math.random() * 3)];
}

export function reweight(ai: Ai) {
  ai.weights = dirichlet(ai.weights.length);
}

export function tickPrice(ai: Ai) {
  const last = ai.prices[ai.prices.length - 1];
  ai.prices.push(last * (1 + (Math.random() - 0.48) * 0.02));
  if (ai.prices.length > HISTORY) ai.prices.shift();
}

export function reestimate(ai: Ai) {
  ai.betas = betaCloud();
}

export function repick(ai: Ai) {
  // A cautious profile sits low on the frontier, a bold one high.
  ai.pick = Math.max(0.08, Math.min(0.92, (ai.risk - 1) / 4 + (Math.random() - 0.5) * 0.2));
}

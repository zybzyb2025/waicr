'use strict';

// Q-Set v15 — 4 paradigms × 4 dimensions × 2 statements = 32 items.
// Mirrors app/src/data/statements.ts. Update both files together if Q-set changes.

const PARADIGMS = {
  TR: 'Technical Rationality',
  MI: 'Market Innovation',
  SR: 'Social Rights',
  SC: 'State Capacity',
};

const STATEMENTS = [
  // Technical Rationality
  { id:  1, paradigm: 'TR', dimension: 'Object',    text: 'AI governance should give priority to the limited explainability of AI behaviour.' },
  { id:  2, paradigm: 'TR', dimension: 'Object',    text: 'AI governance should give priority to the risk that AI systems cannot be fully controlled.' },
  { id:  3, paradigm: 'TR', dimension: 'Subject',   text: 'AI governance should be primarily led by technical experts.' },
  { id:  4, paradigm: 'TR', dimension: 'Subject',   text: 'AI governance decisions should rest mainly on expert knowledge and evidence.' },
  { id:  5, paradigm: 'TR', dimension: 'Mechanism', text: 'AI governance should give priority to technical standards and certification.' },
  { id:  6, paradigm: 'TR', dimension: 'Mechanism', text: 'AI risks should be governed mainly through continuous monitoring and assessment.' },
  { id:  7, paradigm: 'TR', dimension: 'Goal',      text: 'AI governance should prioritise the safety and controllability of AI systems.' },
  { id:  8, paradigm: 'TR', dimension: 'Goal',      text: 'AI governance should allow AI systems that perform reliably to operate autonomously.' },
  // Market Innovation
  { id:  9, paradigm: 'MI', dimension: 'Object',    text: 'AI governance must avoid excessive intervention in market activities.' },
  { id: 10, paradigm: 'MI', dimension: 'Object',    text: 'AI governance must overcome the problem of regulatory uncertainty.' },
  { id: 11, paradigm: 'MI', dimension: 'Subject',   text: 'Companies and developers are often better placed to understand AI development in practice.' },
  { id: 12, paradigm: 'MI', dimension: 'Subject',   text: 'AI governance should be primarily driven by market actors.' },
  { id: 13, paradigm: 'MI', dimension: 'Mechanism', text: 'The merits of AI should be determined mainly through market competition.' },
  { id: 14, paradigm: 'MI', dimension: 'Mechanism', text: 'AI governance should rely mainly on industry self-regulation and consensus.' },
  { id: 15, paradigm: 'MI', dimension: 'Goal',      text: 'AI governance must not come at the expense of innovation and dynamism.' },
  { id: 16, paradigm: 'MI', dimension: 'Goal',      text: 'AI governance should give priority to preserving the initiative of market actors.' },
  // Social Rights
  { id: 17, paradigm: 'SR', dimension: 'Object',    text: 'AI governance should give priority to addressing how AI amplifies social bias and inequality.' },
  { id: 18, paradigm: 'SR', dimension: 'Object',    text: 'AI governance should pay particular attention to AI being used to manipulate and surveil individuals.' },
  { id: 19, paradigm: 'SR', dimension: 'Subject',   text: 'Affected populations should participate in AI governance rule-making.' },
  { id: 20, paradigm: 'SR', dimension: 'Subject',   text: 'AI applications must be subject to oversight by civil society organisations.' },
  { id: 21, paradigm: 'SR', dimension: 'Mechanism', text: 'AI governance should rely mainly on social impact assessments to keep the risks of AI applications in check.' },
  { id: 22, paradigm: 'SR', dimension: 'Mechanism', text: 'Individuals should have the right to opt out of AI-based decision-making.' },
  { id: 23, paradigm: 'SR', dimension: 'Goal',      text: 'Humans must retain ultimate decision-making authority over AI systems.' },
  { id: 24, paradigm: 'SR', dimension: 'Goal',      text: 'AI governance must give priority to safeguarding human autonomy and dignity.' },
  // State Capacity
  { id: 25, paradigm: 'SC', dimension: 'Object',    text: "AI governance should give priority to AI's impact on national security and social stability." },
  { id: 26, paradigm: 'SC', dimension: 'Object',    text: 'AI governance must give priority to the strategic competition between states over AI.' },
  { id: 27, paradigm: 'SC', dimension: 'Subject',   text: 'The state should be responsible for coordinating the various actors in AI governance.' },
  { id: 28, paradigm: 'SC', dimension: 'Subject',   text: 'The state should take a leading role in AI governance.' },
  { id: 29, paradigm: 'SC', dimension: 'Mechanism', text: 'AI governance should rely mainly on state regulation of critical algorithms, computing power, data and related resources.' },
  { id: 30, paradigm: 'SC', dimension: 'Mechanism', text: 'The state must establish a compulsory system for AI registration and review.' },
  { id: 31, paradigm: 'SC', dimension: 'Goal',      text: 'AI governance should safeguard national sovereignty.' },
  { id: 32, paradigm: 'SC', dimension: 'Goal',      text: "AI governance must safeguard the country's autonomy in developing AI technology." },
];

module.exports = { STATEMENTS, PARADIGMS };

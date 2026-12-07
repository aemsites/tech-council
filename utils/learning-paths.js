export const LEARNING_PATHS = [
  {
    id: 'mcp-in-practice',
    title: 'MCP in practice',
    description: 'Talks on MCP, server discovery, and connecting REST services to AI clients.',
    topic: 'MCP',
    steps: [
      { id: 'foundations', title: 'Unlocking the power of MCP' },
      { id: 'discovery', title: 'MCP Registry: Connect, Build and Discover' },
      {
        id: 'gateway',
        title: 'MCP Gateway: A Configuration-Driven Gateway for Onboarding REST Services to AI Clients.',
      },
    ],
    tools: ['mcp-setup', 'EasyMCP'],
  },
  {
    id: 'building-agentic-systems',
    title: 'Building agentic systems',
    description: 'Related talks on AI agents, retrieval, enterprise applications, and multi-agent design.',
    topic: 'AI agents',
    steps: [
      { id: 'foundations', title: 'Building Intelligent Agents' },
      { id: 'retrieval', title: 'Reason, Retrieve, Act: Agentic AI with RAG' },
      {
        id: 'implementation',
        title: 'Building Enterprise-Grade Agentic AI Applications with LangChain & Node.js',
      },
      { id: 'multi-agent', title: 'Designing Multi-Agent Systems in Practice' },
    ],
    tools: ['devx-agents-md-bootstrap'],
  },
  {
    id: 'evaluating-and-testing-ai',
    title: 'Evaluating and testing AI',
    description: 'Talks on evaluation methods, automated judges, and quality checks for AI systems.',
    topic: 'AI quality',
    steps: [
      { id: 'evaluation', title: 'LLM Evaluation for the Real World' },
      { id: 'judges', title: 'LLM Judge Evaluator & Auto Prompt Tuning' },
      { id: 'testing', title: 'AI Agentic Testing' },
      {
        id: 'semantic-quality',
        title: 'SentriQ - Semantic Evaluation for Nuanced conText, Regional Intelligence & Quality',
      },
    ],
    tools: ['devx-langsmith'],
  },
];

export function normalizeTitle(value) {
  return String(value || '').trim().replace(/\s+/g, ' ').toLowerCase();
}

export function resolveLearningPaths(recordings) {
  const byTitle = new Map(recordings.filter((row) => row?.title)
    .map((row) => [normalizeTitle(row.title), row]));
  return LEARNING_PATHS.map((path) => ({
    ...path,
    steps: path.steps.map((step) => ({
      ...step,
      recording: byTitle.get(normalizeTitle(step.title)) || null,
    })),
  }));
}

export function learningPathUrl(path) {
  return `/recordings?${new URLSearchParams({ collection: path.id })}`;
}

export function learningTalkUrl(path, recording) {
  return `/recordings?${new URLSearchParams({ talk: recording.title, collection: path.id })}`;
}

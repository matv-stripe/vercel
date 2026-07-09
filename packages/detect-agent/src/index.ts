import { access } from 'node:fs/promises';
import { constants } from 'node:fs';
import agentsConfig from './agents.json';

export const KNOWN_AGENTS = {
  CURSOR: 'cursor',
  CURSOR_CLI: 'cursor-cli',
  CLAUDE: 'claude',
  COWORK: 'cowork',
  DEVIN: 'devin',
  REPLIT: 'replit',
  GEMINI: 'gemini',
  CODEX: 'codex',
  ANTIGRAVITY: 'antigravity',
  AUGMENT_CLI: 'augment-cli',
  OPENCODE: 'opencode',
  GITHUB_COPILOT: 'github-copilot',
  V0: 'v0',
} as const;

export type KnownAgentNames = (typeof KNOWN_AGENTS)[keyof typeof KNOWN_AGENTS];

export interface KnownAgentDetails {
  name: KnownAgentNames;
}

export type AgentResult =
  | {
      isAgent: true;
      agent: KnownAgentDetails;
    }
  | {
      isAgent: false;
      agent: undefined;
    };

type Condition =
  | { type: 'env_set'; name: string }
  | { type: 'env_value'; name: string; value: string }
  | { type: 'file_exists'; path: string }
  | { type: 'all'; conditions: Condition[] };

async function matchesCondition(condition: Condition): Promise<boolean> {
  if (condition.type === 'env_set') {
    return !!process.env[condition.name];
  }
  if (condition.type === 'env_value') {
    return process.env[condition.name] === condition.value;
  }
  if (condition.type === 'file_exists') {
    try {
      await access(condition.path, constants.F_OK);
      return true;
    } catch {
      return false;
    }
  }
  // type === 'all': every sub-condition must match
  for (const sub of condition.conditions) {
    if (!(await matchesCondition(sub))) {
      return false;
    }
  }
  return true;
}

export async function determineAgent(): Promise<AgentResult> {
  const aiAgentRaw = process.env.AI_AGENT;
  if (aiAgentRaw) {
    const aiAgent = aiAgentRaw.trim();
    if (aiAgent) {
      for (const agent of agentsConfig.agents) {
        if (agent.aiAgentAliases?.includes(aiAgent)) {
          return {
            isAgent: true,
            agent: { name: agent.name as KnownAgentNames },
          };
        }
      }
      return { isAgent: true, agent: { name: aiAgent as KnownAgentNames } };
    }
  }

  for (const agent of agentsConfig.agents) {
    for (const condition of agent.conditions as Condition[]) {
      if (await matchesCondition(condition)) {
        return {
          isAgent: true,
          agent: { name: agent.name as KnownAgentNames },
        };
      }
    }
  }

  return { isAgent: false, agent: undefined };
}

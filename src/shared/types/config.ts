import { DEFAULT_STORYBOARDS_CONFIG, type StoryboardsConfig } from './storyboards';

export interface CockpitConfig {
  general: GeneralConfig;
  scm: ScmConfig;
  ai: AiConfig;
  knowledgeBase: KnowledgeBaseConfig;
  infrastructure: InfrastructureConfig;
  specs: SpecsConfig;
  storyboards: StoryboardsConfig;
}

export interface GeneralConfig {
  workspaceRoot: string;
  /** Repositories the workspace selector offers, newest first (SPEC-0086). */
  workspaces?: string[];
  theme: ThemeSetting;
  fontSize: number;
  sidebarCollapsed: boolean;
}

export interface ScmConfig {
  defaultBranch: string;
}

/** An MCP server the assistant's agent may use as a tool source (SPEC-0042). */
export interface AiMcpServer {
  name: string;
  /** HTTP(S) endpoint of the MCP server's streamable-HTTP transport. */
  url: string;
}

export interface AiConfig {
  provider: 'anthropic' | 'openai' | 'local';
  model: string;
  apiKeyEnvVar: string;
  /**
   * An explicit API key value. When set, it takes precedence over the `apiKeyEnvVar` lookup,
   * so a local vLLM server with a non-standard key can be configured without exporting an env var.
   */
  apiKey?: string;
  maxTokens: number;
  temperature: number;
  /** OpenAI-compatible endpoint for the `local` provider (e.g. Ollama `:11434/v1` or a vLLM server). */
  baseUrl?: string;
  /** MCP servers exposing tools to the agent. Empty/absent = KB-search tool only. */
  mcpServers?: AiMcpServer[];
  /**
   * The knowledge server's MCP endpoint (streamable HTTP) used by the KB chat (SPEC-0062). When it
   * is unreachable the chat falls back to local KB search and read tools.
   */
  knowledgeServerUrl?: string;
}

/** No knowledge server unless the project (cockpit.yaml `knowledgeBase.serverUrl`) or the user names one. */
export const DEFAULT_KNOWLEDGE_SERVER_URL = '';

export interface KnowledgeBaseConfig {
  rootPath: string;
  /** More Markdown folders shown next to the knowledge base, from cockpit.yaml `knowledgeBase.additionalRoots`. */
  additionalRoots?: string[];
}

export interface InfrastructureConfig {
  dockerEnabled: boolean;
  /** Seconds between Docker container-list refreshes (default 5). */
  dockerRefreshIntervalSeconds: number;
  /** Path to the `docker` CLI. Defaults to `docker` (found on PATH). Override for non-standard installs. */
  dockerPath?: string;
  kubernetesEnabled: boolean;
  /** The kubeconfig context the Kubernetes view uses (SPEC-0085); unset: `docker-desktop`, else the current one. */
  kubernetesContext?: string;
  /** Path to the `kubectl` CLI. Defaults to `kubectl` (found on PATH). */
  kubectlPath?: string;
  /** Extra `.http` files the API Explorer lists as templates, workspace-relative or absolute. */
  apiTemplateSources: string[];
}

export interface SpecsConfig {
  openApiPaths: string[];
  avroPaths: string[];
}

/**
 * The cockpit's themes (DC-0019). Their colours are the `[data-theme]` blocks in
 * `src/renderer/styles/globals.css`; `base` decides which `dark:` styles, stage colours, editor and
 * diagram themes go with them.
 */
export const THEMES = [
  { id: 'light', label: 'Light', base: 'light' },
  { id: 'dark', label: 'Dark', base: 'dark' },
  { id: 'matador', label: 'Matador', base: 'dark' },
  { id: 'jurassic', label: 'Jurassic', base: 'dark' },
  { id: 'abyss', label: 'Abyss', base: 'dark' },
  { id: 'sandstone', label: 'Sandstone', base: 'light' },
] as const;

export type ThemeId = (typeof THEMES)[number]['id'];
/** `system` is the light or dark theme, whichever the desktop prefers. */
export type ThemeSetting = ThemeId | 'system';

/** The theme setting as read from config.json: `dark` for a value the cockpit does not know. */
export function themeSetting(value: unknown): ThemeSetting {
  return value === 'system' ? value : (THEMES.find((t) => t.id === value)?.id ?? 'dark');
}

/** The editors' font size range and fallback (General → Font Size, DC-0009). */
export const EDITOR_FONT_SIZE = { min: 10, max: 24, fallback: 14 } as const;

/** The font size the Monaco editors use: an integer from 10 to 24, otherwise 14 (e.g. a hand-edited config.json). */
export function editorFontSize(value: unknown): number {
  return typeof value === 'number' && Number.isInteger(value) && value >= EDITOR_FONT_SIZE.min && value <= EDITOR_FONT_SIZE.max
    ? value
    : EDITOR_FONT_SIZE.fallback;
}

export const DEFAULT_CONFIG: CockpitConfig = {
  general: {
    // Empty by default: the main process fills it from the git repo the app runs inside, so a
    // fresh checkout works on any machine. An explicit path saved in Settings always wins.
    workspaceRoot: '',
    theme: 'dark',
    fontSize: 14,
    sidebarCollapsed: false,
  },
  scm: {
    defaultBranch: 'main',
  },
  ai: {
    provider: 'anthropic',
    model: 'claude-sonnet-4-6',
    apiKeyEnvVar: 'ANTHROPIC_API_KEY',
    maxTokens: 4096,
    temperature: 0.7,
    // baseUrl is intentionally absent (the `local` provider has no default endpoint; a missing
    // baseUrl is a surfaced configuration error, AC-3). mcpServers defaults to "none configured".
    mcpServers: [],
    knowledgeServerUrl: DEFAULT_KNOWLEDGE_SERVER_URL,
  },
  knowledgeBase: {
    rootPath: 'knowledge-base',
  },
  infrastructure: {
    dockerEnabled: true,
    dockerRefreshIntervalSeconds: 5,
    kubernetesEnabled: false,
    apiTemplateSources: [],
  },
  specs: {
    openApiPaths: [],
    avroPaths: [],
  },
  storyboards: { ...DEFAULT_STORYBOARDS_CONFIG, roots: [...DEFAULT_STORYBOARDS_CONFIG.roots] },
};

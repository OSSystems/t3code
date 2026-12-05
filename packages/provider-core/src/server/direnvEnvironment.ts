import type { ThreadId } from "@t3tools/contracts/baseSchemas";

/** Variables to set (string) or unset (null), as `direnv export json` reports them. */
export type DirenvEnvironmentDiff = Readonly<Record<string, string | null>>;

/**
 * Values the provider set itself (differing from the server environment, like `CLAUDE_CONFIG_DIR`)
 * win over the `.envrc`. A differing PATH instead gets the `.envrc` entries in front.
 */
export function applyDirenvEnvironment(
  base: NodeJS.ProcessEnv,
  diff: DirenvEnvironmentDiff | undefined,
  serverEnv: NodeJS.ProcessEnv = process.env,
): NodeJS.ProcessEnv {
  if (!diff) return base;
  const next: NodeJS.ProcessEnv = { ...base };
  for (const [name, value] of Object.entries(diff)) {
    // A provider copies PATH when it is built, and the server refreshes its own PATH from the
    // login shell later. So PATH can differ without user configuration: add the .envrc entries.
    if (
      name === "PATH" &&
      value !== null &&
      base.PATH !== undefined &&
      base.PATH !== serverEnv.PATH
    ) {
      next.PATH = prependMissingPathEntries(value, base.PATH);
      continue;
    }
    if (base[name] !== serverEnv[name]) continue;
    if (value === null) delete next[name];
    else next[name] = value;
  }
  return next;
}

function prependMissingPathEntries(direnvPath: string, basePath: string): string {
  const baseEntries = basePath.split(":");
  const known = new Set(baseEntries);
  const added = direnvPath.split(":").filter((entry) => !known.has(entry));
  return [...added, ...baseEntries].join(":");
}

// ProviderSessionManagerV2 loads the diff before opening a session; adapters
// read it while building the provider's launch environment.
const diffsByThread = new Map<ThreadId, DirenvEnvironmentDiff>();

export function setThreadDirenvEnvironment(
  threadId: ThreadId,
  diff: DirenvEnvironmentDiff | undefined,
): void {
  if (diff && Object.keys(diff).length > 0) diffsByThread.set(threadId, diff);
  else diffsByThread.delete(threadId);
}

export function readThreadDirenvEnvironment(threadId: ThreadId): DirenvEnvironmentDiff | undefined {
  return diffsByThread.get(threadId);
}

export function clearAllThreadDirenvEnvironments(): void {
  diffsByThread.clear();
}

/** `base` with the thread's direnv environment applied, or `base` untouched. */
export function withThreadDirenvEnvironment(
  base: NodeJS.ProcessEnv,
  threadId: ThreadId,
): NodeJS.ProcessEnv {
  return applyDirenvEnvironment(base, diffsByThread.get(threadId));
}

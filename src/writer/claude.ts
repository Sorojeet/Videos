/** The parts of the claude.ai page runtime that the writer uses. Each is null where it isn't offered. */
export type Sample = (input: string, options?: {onText?: (e: {text: string}) => void; signal?: AbortSignal; modelTier?: 'quick' | 'default' | 'complex'; cache?: boolean}) => Promise<{text: string; truncated: boolean}>;
export type Tts = {
  speak: (lines: {text: string; voice?: string; id?: string}[], options?: {rate?: number; language?: string}) => Promise<void>;
  stop: () => void;
  onLine: (f: (e: {line: number; id?: string}) => void) => unknown;
};
export type Comments = {
  anchorFor: (el: Element) => Promise<unknown>;
  canSendToClaude: () => Promise<string>;
  sendToClaude: (target: {anchor: unknown; text: string}) => Promise<unknown>;
};
type Snapshot = {id: string; exists: boolean; data: () => Record<string, unknown> | undefined};
export type Db = {
  doc: (path: string) => {set: (value: object) => Promise<void>; delete: () => Promise<void>};
  collection: (path: string) => {onSnapshot: (next: (s: {docs: Snapshot[]}) => void, fail?: (e: unknown) => void) => () => void};
};
type Hot = {data?: unknown; ready?: (f: (data: unknown) => void) => void; snapshot?: (f: () => unknown) => void};
type Runtime = {use: (name: string) => Promise<unknown>; hot?: Hot};

const runtime = (window as unknown as {claude?: Runtime}).claude;
export const use = <T,>(name: string): Promise<T | null> => (runtime ? runtime.use(name).then((v) => (v ?? null) as T | null, () => null) : Promise.resolve(null));
export const hot = runtime?.hot;

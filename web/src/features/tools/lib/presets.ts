import type { ApiToolServer } from "@/lib/api/types";
import { MAX_ATTACHED, offeredFor, sortedSet } from "./servers";
import { attachable } from "./user-servers";

/**
 * A named set of tool servers for one kind of factory work (E3-T3). A preset is a shortcut in the
 * picker, never a way round its rules: only servers the deployment currently lists, that the
 * chosen agent may use and that are ready to attach can be chosen. The server ids are the names in
 * `GET /api/tool-servers` (ADR 0024); a deployment that does not offer one simply leaves it out.
 */
export type ToolPreset = {
  id: string;
  label: string;
  description: string;
  /** Server ids this bundle asks for, in the order the picker shows them. */
  serverIds: readonly string[];
};

/**
 * The four bundles of E3-T3. The ids are the names a deployment uses in `toolServers` (ADR 0024),
 * not agent-local MCP servers: `context7` is the docs server of the chart, `websearch` the search
 * server of the dev and live stacks, and `factory-mcp` the factory status server when an operator
 * adds it to the attachable list with only its read tools. A deployment that offers none of them
 * sees the presets disabled and says what is missing; no id is invented or attached by force.
 */
export const TOOL_PRESETS: readonly ToolPreset[] = [
  {
    id: "app-builder-full",
    label: "App Builder Full",
    description: "Docs, web lookup and factory status: everything an app build needs.",
    serverIds: ["context7", "websearch", "factory-mcp"],
  },
  {
    id: "backend-schema",
    label: "Backend & Schema",
    description: "Library docs and web lookup for schema-first server work.",
    serverIds: ["context7", "websearch"],
  },
  {
    id: "flutter-ui",
    label: "Flutter UI",
    description: "Current Flutter and Fespalier docs for the mobile screen.",
    serverIds: ["context7"],
  },
  {
    id: "ops-read-only",
    label: "Ops Read-Only",
    description: "Factory container, Actions and store status, when the deployment offers it.",
    serverIds: ["factory-mcp"],
  },
];

/** What applying a preset can actually attach, and what it had to leave out. */
export type PresetChoice = {
  ids: string[];
  /** The bundle's servers this deployment does not list at all. */
  missing: string[];
  /** Listed servers that cannot be attached for this agent yet (needs a key, or not for it). */
  unavailable: string[];
  /** Listed and attachable, but beyond the thread's cap of 16. */
  overCap: string[];
};

/**
 * Resolve a preset against the live list. The result is the whole selection for a new chat or a
 * thread: applying a bundle replaces the old choice, as a preset is a named set and not an extra
 * toggle. Existing choices outside the bundle are not carried over.
 */
export function presetChoice(
  preset: ToolPreset,
  servers: readonly ApiToolServer[],
  agentId: string | null,
): PresetChoice {
  const offered = new Map(offeredFor(servers, agentId).map((server) => [server.id, server]));
  const all = new Map(servers.map((server) => [server.id, server]));
  const choice: PresetChoice = { ids: [], missing: [], unavailable: [], overCap: [] };

  for (const id of preset.serverIds) {
    const server = offered.get(id);
    if (!server) {
      (all.has(id) ? choice.unavailable : choice.missing).push(id);
      continue;
    }
    if (!attachable(server)) {
      choice.unavailable.push(id);
      continue;
    }
    if (choice.ids.length >= MAX_ATTACHED) {
      choice.overCap.push(id);
      continue;
    }
    choice.ids.push(id);
  }
  choice.ids = sortedSet(choice.ids);
  return choice;
}

/** The names to show in a preset's tooltip, from the live list where possible. */
export const presetNames = (preset: ToolPreset, servers: readonly ApiToolServer[]): string =>
  preset.serverIds.map((id) => servers.find((s) => s.id === id)?.name ?? id).join(", ");

import { describe, expect, it } from "vitest";
import type { ApiToolServer } from "@/lib/api/types";
import { presetChoice, presetNames, TOOL_PRESETS, type ToolPreset } from "./presets";
import { MAX_ATTACHED } from "./servers";

const server = (fields: Partial<ApiToolServer> & { id: string; name: string }) =>
  fields as ApiToolServer;

const bundle: ToolPreset = {
  id: "backend",
  label: "Backend & Schema",
  description: "Database and API tools.",
  serverIds: ["schema", "api", "github"],
};

describe("a tool preset in the picker", () => {
  it("offers the four named bundles with ids a deployment can configure", () => {
    expect(TOOL_PRESETS.map((preset) => preset.label)).toEqual([
      "App Builder Full",
      "Backend & Schema",
      "Flutter UI",
      "Ops Read-Only",
    ]);
    for (const preset of TOOL_PRESETS) {
      expect(preset.id).toMatch(/^[a-z0-9][a-z0-9-]{0,30}$/);
      expect(preset.serverIds.length).toBeGreaterThan(0);
      for (const id of preset.serverIds) expect(id).toMatch(/^[a-z0-9][a-z0-9-]{0,30}$/);
    }
  });

  it("resolves only servers the live list offers for this agent, in a stable order", () => {
    const servers = [
      server({ id: "schema", name: "Schema" }),
      server({ id: "api", name: "API" }),
      server({ id: "github", name: "GitHub", agents: ["architect"] }),
    ];
    expect(presetChoice(bundle, servers, "coder")).toEqual({
      ids: ["api", "schema"],
      missing: [],
      unavailable: ["github"],
      overCap: [],
    });
    expect(presetChoice(bundle, servers, "architect").ids).toEqual(["api", "github", "schema"]);
  });

  it("names what is absent and what needs setting up, and leaves a personal server that is not ready off", () => {
    const servers = [
      server({ id: "schema", name: "Schema" }),
      server({ id: "api", name: "My API", own: true, status: "needs_auth" }),
    ];
    expect(presetChoice(bundle, servers, null)).toEqual({
      ids: ["schema"],
      missing: ["github"],
      unavailable: ["api"],
      overCap: [],
    });
    expect(presetNames(bundle, servers)).toBe("Schema, My API, github");
  });

  it("never attaches more than the thread's cap", () => {
    const ids = Array.from({ length: MAX_ATTACHED + 2 }, (_, i) => `s-${i}`);
    const big: ToolPreset = { ...bundle, serverIds: ids };
    const choice = presetChoice(
      big,
      ids.map((id) => server({ id, name: id })),
      null,
    );
    expect(choice.ids).toHaveLength(MAX_ATTACHED);
    expect(choice.overCap).toEqual(["s-16", "s-17"]);
  });
});

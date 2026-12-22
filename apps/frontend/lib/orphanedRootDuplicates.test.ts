import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const REPO_ROOT = path.resolve(process.cwd(), "../..");

describe("orphaned root duplicates (#1308)", () => {
  it.each(["app", "components", "hooks"])(
    "removes the stale root-level %s directory",
    (directory) => {
      expect(fs.existsSync(path.join(REPO_ROOT, directory))).toBe(false);
    }
  );

  it("keeps the workspace ModelViewer implementation", async () => {
    const modelViewer =
      await import("../components/3d-model-viewer/ModelViewer");
    expect(typeof modelViewer.ModelViewer).toBe("function");
  });

  it("keeps the workspace agent config hook", async () => {
    const agentConfig = await import("../hooks/useAgentConfig");
    expect(typeof agentConfig.useAgentConfig).toBe("function");
  });

  it("keeps the workspace user profile hooks", async () => {
    const userProfile = await import("../hooks/useUserProfile");
    expect(typeof userProfile.useUserProfile).toBe("function");
    expect(typeof userProfile.useSaveUserProfile).toBe("function");
  });
});

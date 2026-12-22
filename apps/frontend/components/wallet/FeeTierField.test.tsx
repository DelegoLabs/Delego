import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { FeeTierField } from "./FeeTierField";
import { NetworkProvider } from "../../hooks/useNetwork";

const feeStats = {
  last_ledger_base_fee: 100,
  max_fee: { p50: 100, p95: 240, p99: 800 },
};

afterEach(() => {
  vi.unstubAllGlobals();
});

function stubHorizon() {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith("/fee_stats")) {
        return new Response(JSON.stringify(feeStats), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      return new Response("{}", { status: 404 });
    })
  );
}

function renderField() {
  return render(
    <NetworkProvider>
      <FeeTierField />
    </NetworkProvider>
  );
}

describe("FeeTierField", () => {
  it("shows live fee tiers with confirmation times", async () => {
    stubHorizon();
    renderField();

    expect(await screen.findByText("240 stroops · ~5s")).toBeInTheDocument();
    expect(screen.getAllByText("~5s ledger confirmation")).toHaveLength(3);
    expect(
      screen.getByText("Live percentile fees from the network fee stats.")
    ).toBeInTheDocument();
  });

  it("passes the existing fiat rate source to the fee selector", async () => {
    stubHorizon();
    renderField();

    expect(await screen.findAllByText(/≈ \$/)).toHaveLength(3);
    expect(screen.getAllByText(/\(stale\)/)).toHaveLength(3);
    expect(
      screen.getByRole("button", { name: "About fiat fee estimates" })
    ).toBeInTheDocument();
  });
});

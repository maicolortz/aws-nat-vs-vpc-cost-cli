import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { DEFAULT_WORKLOAD, compareAwsNetworkCosts } from "../src/index.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const CLI = path.join(ROOT, "bin", "cli.mjs");

test("S3/DynamoDB Gateway Endpoint removes full $0.045 USD/GB NAT processing charge", () => {
  const res = compareAwsNetworkCosts(DEFAULT_WORKLOAD);
  assert.equal(res.optimized.gatewayEndpointMonthlyUsd, 0);
  assert.equal(res.savings.s3GatewaySavingsMonthlyUsd, 2160);
});

test("calculates Interface Endpoint break-even GB per service across AZs", () => {
  const res = compareAwsNetworkCosts(DEFAULT_WORKLOAD);
  // 3 AZ * 730h * 0.01 USD = 21.90 USD / (0.045 USD - 0.01 USD = 0.035 USD) = 626 GB
  assert.equal(res.savings.interfaceBreakEvenGbPerService, 626);
});

test("low-volume Interface Endpoint triggers advisory warning", () => {
  const res = compareAwsNetworkCosts({
    ...DEFAULT_WORKLOAD,
    otherAwsApiGbPerMonth: 200,
    interfaceEndpointServices: 4,
  });
  assert.ok(res.savings.interfaceNetSavingsMonthlyUsd < 0);
  assert.ok(res.recommendations.some((r) => r.includes("break-even") || r.includes("below")));
});

test("CLI --demo, --json, and --input execute cleanly", () => {
  const out = execFileSync("node", [CLI, "--demo"], { encoding: "utf8" });
  assert.match(out, /EST\. MONTHLY SAVINGS/);
  assert.match(out, /USD/);

  const parsed = JSON.parse(
    execFileSync("node", [CLI, "--input", "examples/prod-vpc.json", "--json"], { cwd: ROOT, encoding: "utf8" })
  );
  assert.ok(parsed.savings.annualSavingsUsd > 30000);
});

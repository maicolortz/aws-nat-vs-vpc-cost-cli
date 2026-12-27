#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { DEFAULT_WORKLOAD, compareAwsNetworkCosts, formatAwsReport } from "../src/index.mjs";

const args = process.argv.slice(2);

function printHelp() {
  console.log(`aws-nat-vs-vpc-cost-cli — Offline AWS NAT Gateway vs VPC Endpoint cost comparator

Usage:
  node bin/cli.mjs --demo
  node bin/cli.mjs --demo --json
  node bin/cli.mjs --input examples/prod-vpc.json --s3-gb 80000 --cross-az-gb 35000

Options:
  --demo                 Run bundled 3-AZ production VPC workload
  --input <file.json>    Load custom network traffic profile JSON
  --s3-gb <n>            Override S3/DynamoDB GB per month
  --api-gb <n>           Override other AWS API GB per month
  --ext-gb <n>           Override external internet NAT GB per month
  --cross-az-gb <n>      Override cross-AZ transfer GB per month
  --egress-gb <n>        Override public internet egress GB per month
  --nat-count <n>        Override NAT Gateway count
  --json                 Emit structured JSON
  --help                 Show this help text
`);
}

function readVal(flag) {
  const idx = args.indexOf(flag);
  if (idx === -1 || idx + 1 >= args.length) return undefined;
  return args[idx + 1];
}

if (args.includes("--help") || args.includes("-h")) {
  printHelp();
  process.exit(0);
}

let input = args.includes("--demo") ? { ...DEFAULT_WORKLOAD } : {};
const file = readVal("--input");
if (file) {
  const loaded = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), file), "utf8"));
  input = { ...input, ...loaded };
}

const map = [
  ["--s3-gb", "s3AndDynamoGbPerMonth"],
  ["--api-gb", "otherAwsApiGbPerMonth"],
  ["--ext-gb", "externalInternetGbPerMonth"],
  ["--cross-az-gb", "crossAzGbPerMonth"],
  ["--egress-gb", "publicInternetEgressGbPerMonth"],
  ["--nat-count", "natGateways"],
];
for (const [f, k] of map) {
  const v = readVal(f);
  if (v !== undefined) input[k] = Number(v);
}

if (!args.includes("--demo") && !file) {
  printHelp();
  process.exit(1);
}

const result = compareAwsNetworkCosts(input);
if (args.includes("--json")) console.log(JSON.stringify(result, null, 2));
else console.log(formatAwsReport(result));

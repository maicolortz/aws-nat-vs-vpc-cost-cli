/**
 * AWS NAT Gateway vs VPC Endpoint & Cross-AZ Network Cost Simulator.
 * Reference pricing defaults use us-east-1 published on-demand rates.
 * Zero external dependencies. Runs offline.
 */

export const AWS_RATES_US_EAST_1 = Object.freeze({
  natGatewayHourlyUsd: 0.045,
  natDataProcessingPerGbUsd: 0.045,
  vpcInterfaceEndpointHourlyPerAzUsd: 0.01,
  vpcInterfaceDataPerGbUsd: 0.01,
  crossAzPerGbBothWaysUsd: 0.02, // 0.01 USD out + 0.01 USD in
  internetEgressTier1PerGbUsd: 0.09,
  cloudfrontEgressPerGbUsd: 0.085,
  cloudfrontFirstTbNoChargeGb: 1024,
});

export const DEFAULT_WORKLOAD = Object.freeze({
  region: "us-east-1",
  hoursPerMonth: 730,
  natGateways: 3,
  availabilityZones: 3,
  s3AndDynamoGbPerMonth: 48000,
  otherAwsApiGbPerMonth: 18000,
  externalInternetGbPerMonth: 6500,
  interfaceEndpointServices: 2,
  crossAzGbPerMonth: 25000,
  publicInternetEgressGbPerMonth: 22000,
});

function round2(n) {
  return Math.round((Number(n) + Number.EPSILON) * 100) / 100;
}

export function compareAwsNetworkCosts(rawInput = {}, rawRates = {}) {
  const w = { ...DEFAULT_WORKLOAD, ...rawInput };
  const r = { ...AWS_RATES_US_EAST_1, ...rawRates };

  const hours = Math.max(1, Number(w.hoursPerMonth) || 730);
  const natCount = Math.max(0, Number(w.natGateways) || 0);
  const azCount = Math.max(1, Number(w.availabilityZones) || 1);
  const s3DynamoGb = Math.max(0, Number(w.s3AndDynamoGbPerMonth) || 0);
  const otherApiGb = Math.max(0, Number(w.otherAwsApiGbPerMonth) || 0);
  const externalGb = Math.max(0, Number(w.externalInternetGbPerMonth) || 0);
  const interfaceServices = Math.max(0, Number(w.interfaceEndpointServices) || 0);
  const crossAzGb = Math.max(0, Number(w.crossAzGbPerMonth) || 0);
  const internetEgressGb = Math.max(0, Number(w.publicInternetEgressGbPerMonth) || 0);

  // Baseline: all private-subnet traffic routed through NAT Gateways
  const natFixedMonthlyUsd = round2(natCount * hours * r.natGatewayHourlyUsd);
  const totalNatGbBaseline = s3DynamoGb + otherApiGb + externalGb;
  const natDataBaselineUsd = round2(totalNatGbBaseline * r.natDataProcessingPerGbUsd);
  const crossAzMonthlyUsd = round2(crossAzGb * r.crossAzPerGbBothWaysUsd);
  const directEgressMonthlyUsd = round2(internetEgressGb * r.internetEgressTier1PerGbUsd);

  const baselineMonthlyUsd = round2(
    natFixedMonthlyUsd + natDataBaselineUsd + crossAzMonthlyUsd + directEgressMonthlyUsd
  );

  // Optimized: S3/DynamoDB via Gateway Endpoint ($0.00 USD/GB), other AWS APIs via Interface Endpoint
  const gatewayEndpointMonthlyUsd = 0; // AWS Gateway Endpoints carry zero hourly or GB surcharge
  const interfaceEndpointFixedUsd = round2(interfaceServices * azCount * hours * r.vpcInterfaceEndpointHourlyPerAzUsd);
  const interfaceEndpointDataUsd = round2(otherApiGb * r.vpcInterfaceDataPerGbUsd);
  const residualNatDataUsd = round2(externalGb * r.natDataProcessingPerGbUsd);

  const billableCfGb = Math.max(0, internetEgressGb - r.cloudfrontFirstTbNoChargeGb);
  const cloudfrontEgressUsd = round2(billableCfGb * r.cloudfrontEgressPerGbUsd);

  const optimizedWithNatUsd = round2(
    natFixedMonthlyUsd +
      residualNatDataUsd +
      gatewayEndpointMonthlyUsd +
      interfaceEndpointFixedUsd +
      interfaceEndpointDataUsd +
      crossAzMonthlyUsd +
      cloudfrontEgressUsd
  );

  const monthlySavingsUsd = round2(baselineMonthlyUsd - optimizedWithNatUsd);
  const annualSavingsUsd = round2(monthlySavingsUsd * 12);
  const s3NatSavingsUsd = round2(s3DynamoGb * r.natDataProcessingPerGbUsd);
  const interfaceSavingsVsNatUsd = round2(
    otherApiGb * r.natDataProcessingPerGbUsd - (interfaceEndpointFixedUsd + interfaceEndpointDataUsd)
  );

  // Break-even GB/month for a single PrivateLink Interface Endpoint service across azCount AZs
  const singleServiceFixedUsd = azCount * hours * r.vpcInterfaceEndpointHourlyPerAzUsd;
  const perGbDelta = r.natDataProcessingPerGbUsd - r.vpcInterfaceDataPerGbUsd;
  const interfaceBreakEvenGbPerService =
    perGbDelta > 0 ? Math.ceil(singleServiceFixedUsd / perGbDelta) : null;

  const recommendations = [];
  if (s3DynamoGb > 0) {
    recommendations.push(
      `Attach VPC Gateway Endpoints for S3/DynamoDB to save $${s3NatSavingsUsd.toFixed(2)} USD/mo immediately.`
    );
  }
  if (interfaceSavingsVsNatUsd > 0) {
    recommendations.push(
      `Move ${otherApiGb.toLocaleString()} GB/mo of AWS service API traffic to Interface Endpoints to save $${interfaceSavingsVsNatUsd.toFixed(2)} USD/mo.`
    );
  } else if (interfaceServices > 0) {
    recommendations.push(
      `Interface Endpoints cost more than NAT below ~${interfaceBreakEvenGbPerService} GB/mo per service across ${azCount} AZs.`
    );
  }
  if (crossAzMonthlyUsd >= 200) {
    recommendations.push(
      `Cross-AZ traffic adds $${crossAzMonthlyUsd.toFixed(2)} USD/mo. Enable topology-aware routing / zone affinity where latency allows.`
    );
  }

  return {
    region: w.region,
    trafficGb: {
      s3AndDynamoGbPerMonth: s3DynamoGb,
      otherAwsApiGbPerMonth: otherApiGb,
      externalInternetGbPerMonth: externalGb,
      crossAzGbPerMonth: crossAzGb,
      publicInternetEgressGbPerMonth: internetEgressGb,
    },
    baseline: {
      natFixedMonthlyUsd,
      natDataBaselineUsd,
      crossAzMonthlyUsd,
      directEgressMonthlyUsd,
      totalMonthlyUsd: baselineMonthlyUsd,
    },
    optimized: {
      natFixedMonthlyUsd,
      residualNatDataUsd,
      gatewayEndpointMonthlyUsd,
      interfaceEndpointFixedUsd,
      interfaceEndpointDataUsd,
      crossAzMonthlyUsd,
      cloudfrontEgressUsd,
      totalMonthlyUsd: optimizedWithNatUsd,
    },
    savings: {
      monthlySavingsUsd,
      annualSavingsUsd,
      savingsPct: baselineMonthlyUsd > 0 ? round2((monthlySavingsUsd / baselineMonthlyUsd) * 10000) / 100 : 0,
      s3GatewaySavingsMonthlyUsd: s3NatSavingsUsd,
      interfaceNetSavingsMonthlyUsd: interfaceSavingsVsNatUsd,
      interfaceBreakEvenGbPerService,
    },
    recommendations,
  };
}

export function formatAwsReport(res) {
  const lines = [
    `AWS NAT Gateway vs VPC Endpoint Audit (${res.region})`,
    "=".repeat(68),
    `  Baseline NAT-Heavy Monthly:     $${res.baseline.totalMonthlyUsd.toFixed(2)} USD`,
    `    - NAT hourly fixed:           $${res.baseline.natFixedMonthlyUsd.toFixed(2)} USD`,
    `    - NAT data processing:        $${res.baseline.natDataBaselineUsd.toFixed(2)} USD`,
    `    - Cross-AZ transfer:          $${res.baseline.crossAzMonthlyUsd.toFixed(2)} USD`,
    `    - Direct internet egress:     $${res.baseline.directEgressMonthlyUsd.toFixed(2)} USD`,
    "-".repeat(68),
    `  Optimized VPC-Endpoint Monthly: $${res.optimized.totalMonthlyUsd.toFixed(2)} USD`,
    `    - S3/DynamoDB Gateway EP:     $${res.optimized.gatewayEndpointMonthlyUsd.toFixed(2)} USD`,
    `    - Interface EP fixed + data:  $${(res.optimized.interfaceEndpointFixedUsd + res.optimized.interfaceEndpointDataUsd).toFixed(2)} USD`,
    `    - Residual external NAT:      $${res.optimized.residualNatDataUsd.toFixed(2)} USD`,
    `    - CloudFront egress est.:     $${res.optimized.cloudfrontEgressUsd.toFixed(2)} USD`,
    "-".repeat(68),
    `  EST. MONTHLY SAVINGS:           $${res.savings.monthlySavingsUsd.toFixed(2)} USD (${res.savings.savingsPct.toFixed(1)}%)`,
    `  EST. ANNUALIZED SAVINGS:        $${res.savings.annualSavingsUsd.toFixed(2)} USD`,
    `  Interface EP break-even/svc:    ${res.savings.interfaceBreakEvenGbPerService} GB/mo`,
  ];
  if (res.recommendations.length > 0) {
    lines.push("", "Recommendations:");
    for (const rec of res.recommendations) lines.push(`  [*] ${rec}`);
  }
  lines.push(
    "",
    "Browser Simulator & Offline Pack ($0.00 USD / $39.00 USD): https://tools.universomaoai.com/tools/aws-network-billshock/"
  );
  return lines.join("\n");
}

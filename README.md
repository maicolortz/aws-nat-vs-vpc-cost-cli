# aws-nat-vs-vpc-cost-cli

![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)
![Node.js >=18](https://img.shields.io/badge/node-%3E%3D18-brightgreen.svg)
![Dependencies: 0](https://img.shields.io/badge/dependencies-0-informational.svg)
![Network: Offline](https://img.shields.io/badge/network-offline%20local-black.svg)

Zero-dependency Node.js (ESM) CLI comparing AWS NAT Gateway traffic bills against S3/DynamoDB Gateway Endpoints (`$0.00 USD`/GB processing), PrivateLink Interface Endpoints (with AZ break-even volume math), cross-AZ transfer costs, and CloudFront egress alternatives using published `us-east-1` reference rates.

- **Interactive Browser Simulator (`$0.00 USD`):** [AWS Network Bill-Shock Simulator](https://tools.universomaoai.com/tools/aws-network-billshock/)

## Quickstart

```bash
git clone https://github.com/maicolortz/aws-nat-vs-vpc-cost-cli.git
cd aws-nat-vs-vpc-cost-cli
node --test

# Run bundled 3-AZ production VPC workload
node bin/cli.mjs --demo

# JSON export for FinOps automation
node bin/cli.mjs --demo --json

# Simulate traffic spike on custom workload profile
node bin/cli.mjs --input examples/prod-vpc.json --s3-gb 80000 --cross-az-gb 35000
```

## Worked Output (`node bin/cli.mjs --demo`)

| Component | Baseline (NAT-Heavy) | Optimized (VPC Endpoints) |
| :--- | ---: | ---: |
| NAT Gateway fixed hourly (`3` AZs) | `$98.55 USD` | `$98.55 USD` |
| NAT data processing (`$0.045 USD`/GB) | `$3,262.50 USD` | `$292.50 USD` (external only) |
| S3 / DynamoDB Gateway Endpoint | — | `$0.00 USD` |
| Interface Endpoints (`2` svcs x `3` AZs) | — | `$223.80 USD` |
| Cross-AZ transfer (`25,000` GB) | `$500.00 USD` | `$500.00 USD` |
| Internet / CloudFront egress (`22,000` GB) | `$1,980.00 USD` | `$1,782.96 USD` |
| **Total Monthly Cost** | **`$5,841.05 USD`** | **`$2,897.81 USD`** |

- Estimated savings: **`$2,943.24 USD`/month** (**`$35,318.88 USD`/year**).
- Interface Endpoint break-even in `3` AZs: **`626` GB/month per service**.

## Browser Tool & Offline Pack (Explicit USD)

| Edition | Pricing (One-Time USD) | Included Capabilities |
| :--- | :--- | :--- |
| **MIT Open-Source CLI (`this repo`)** | `$0.00 USD` | NAT vs VPC Endpoint math, break-even GB calculator, JSON export |
| **Local Browser Simulator** | `$0.00 USD` | Interactive FinOps sliders and multi-region bill-shock modeling |
| **AWS Network FinOps Offline Pack** | `$39.00 USD` | Standalone HTML simulator, remediation checklists, and Terraform migration notes |

- Open the browser tool or review the Offline Pack: [https://tools.universomaoai.com/tools/aws-network-billshock/](https://tools.universomaoai.com/tools/aws-network-billshock/)

## License

MIT License. See [LICENSE](./LICENSE).

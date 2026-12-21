# filter-rules

个人跨端分流规则项目。**GitHub 只管规则，私有订阅只管节点。**

## 最终分流目标

```text
OpenAI / ChatGPT / Codex / Sora / OpenAI 支付
                        -> OpenAI -> 选定的代理节点

Apple Pay 网页付款及中继 -> ApplePay -> 代理或 DIRECT

Apple / LAN / 中国大陆 -> DIRECT

其他所有需要代理的流量
                        -> Personal -> 自己的普通节点
```

## 目录

```text
source/        自维护规则的唯一真源，只改这里
QuantumultX/   自动生成的 Quantumult X 规则
Mihomo/        自动生成的 Clash Verge Rev / Mihomo 规则
examples/      无密钥客户端示例
scripts/       规则生成器
UPSTREAMS.md   直接复用的成熟公共规则
```

`QuantumultX/` 和 `Mihomo/` **不要手改**。修改 `source/*.yaml` 后，GitHub Actions 会自动重新生成两端规则。

## 节点层与规则层分离

公开仓库不保存任何节点、订阅 token、UUID、Reality key 或 MITM 证书。

建议私有订阅内统一命名：

```text
PERSONAL-ANYTLS-01
PERSONAL-VLESS-01
```

客户端按名称筛选：

- `OpenAI` 和 `Personal` 分别从 `^PERSONAL-` 候选中选择节点。
- `ApplePay` 默认走代理，可以在组内切换到 `DIRECT`。

这样换服务器只改私有订阅；改分流只改这个 GitHub 仓库。

## 自维护规则

| 规则 | 默认目标 | QX | Mihomo |
|---|---|---|---|
| OpenAI | OpenAI | `QuantumultX/OpenAI.list` | `Mihomo/OpenAI.yaml` |
| ApplePay | ApplePay | `QuantumultX/ApplePay.list` | `Mihomo/ApplePay.yaml` |
| WebRTC-Protect | Personal | `QuantumultX/WebRTC-Protect.list` | `Mihomo/WebRTC-Protect.yaml` |
| Binance | Personal | `QuantumultX/Binance.list` | `Mihomo/Binance.yaml` |
| Predict | Personal | `QuantumultX/Predict.list` | `Mihomo/Predict.yaml` |
| ClaudeCode | Personal | `QuantumultX/ClaudeCode.list` | `Mihomo/ClaudeCode.yaml` |
| WMLIA | DIRECT | `QuantumultX/WMLIA.list` | `Mihomo/WMLIA.yaml` |
| ChinaTLD | DIRECT | `QuantumultX/ChinaTLD.list` | `Mihomo/ChinaTLD.yaml` |

OpenAI 规则包含 OpenAI 自有域名、ChatGPT/Codex/Sora、实际观察到的区域化 Sentry endpoint，以及 Stripe/Link 等支付链路；它必须排在 Apple 和 CN 直连规则之前。

ApplePay 规则精确匹配 `pay.apple.com` 和 `paymentrelayservice.apple.com`，应排在 Apple 直连规则之前。

## 直接复用上游

Apple、LAN、中国大陆主规则不复制维护，见 [`UPSTREAMS.md`](UPSTREAMS.md)。

## 客户端示例

- Quantumult X：`examples/QuantumultX.conf.example`
- Clash Verge Rev / Mihomo：`examples/Mihomo.yaml.example`

示例中没有真实订阅或节点凭证。

## Quantumult X 签到与换机

签到任务的统一配置清单见 [`examples/QuantumultX.conf.example`](examples/QuantumultX.conf.example) 的 `[task_local]`，凭据获取规则见同一文件的 `[rewrite_remote]`。高德打车、华住会继续引用第三方脚本；线报酷使用本仓库脚本。华住会保留默认关闭状态。

- 使用同一份 iCloud 配置的设备，将新增任务和所需重写合并到现用配置的同名小节，已有同名任务应替换而非重复添加。不要用示例文件覆盖现用完整配置。
- QX 只加载 `require-devices` 包含当前设备 ID 的任务。换机时，应在实际 iCloud 配置中把所有旧设备 ID 更新为新手机 ID；新 ID 在「设置 → 其他设置 → 关于」查看。需要仅一台设备执行时保留该限制；希望所有同步设备均能加载任务时可省略该参数，但需自行避免多设备重复执行。
- 公开仓库不保存真实设备 ID、Cookie、登录 token、节点凭证或证书。示例不设置设备限制，不代表已经修改设备上的配置。
- 换机后确认 QX 隧道、任务、重写、MITM 与证书信任设置；如凭据未迁移或失效，按需在对应 APP 重新进入签到页面，高德进入打车福利中心，华住会进入签到页（需手动启用相应重写和任务）。线报酷参见[安装说明](rewrites/QuantumultX/xianbao/README.md)。
- 第三方脚本由各上游维护；配置可加载不等于签到接口可用，需在自己的设备上手动执行验证。

[QX 官方配置示例](https://github.com/crossutility/Quantumult-X/blob/master/sample.conf)

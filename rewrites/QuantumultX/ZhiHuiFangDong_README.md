# 智慧房东去广告 · Quantumult X

版本：1.0.0（2026-09-08）。根据用户提供的 QX 1.8.0 HAR 编写。

## 文件与安装

**先启用精准版。** 把下面的地址添加到 QX「重写资源」，开启重写和 MitM，并确保自己的 QX CA 证书已经安装且完全信任。脚本由规则自动引用，不用另建定时任务。

```text
https://raw.githubusercontent.com/amudream/filter-rules/main/rewrites/QuantumultX/ZhiHuiFangDong_remove_ads.snippet
```

编辑配置时，仅将这一行追加到已有的 `[rewrite_remote]` 段，不要覆盖整份配置：

```ini
[rewrite_remote]
https://raw.githubusercontent.com/amudream/filter-rules/main/rewrites/QuantumultX/ZhiHuiFangDong_remove_ads.snippet, tag=智慧房东去广告, update-interval=86400, opt-parser=false, enabled=true
```

规则自带 `hostname = api.zhihuifangdong.net`。不要把该业务域名加入 REJECT。无需添加全域名 MitM，也不要公开 CA 证书或私钥。

**开屏或视频广告仍出现时，再启用可选 SDK 兜底。** 将下列地址添加到「分流资源」，使用 REJECT 策略，确保优先于会命中的中国直连或白名单规则。此部分不需要 MitM。

```text
https://raw.githubusercontent.com/amudream/filter-rules/main/rewrites/QuantumultX/ZhiHuiFangDong_ad_sdk.list
```

以下示例默认关闭可选兜底；需要时改成 `enabled=true`：

```ini
[filter_remote]
https://raw.githubusercontent.com/amudream/filter-rules/main/rewrites/QuantumultX/ZhiHuiFangDong_ad_sdk.list, tag=智慧房东广告SDK兜底, force-policy=reject, inserted-resource=true, update-interval=86400, opt-parser=false, enabled=false
```

**SDK 兜底是设备级域名拦截，不是按 App 隔离。** 其他 App 使用相同广告域名时也会受影响，包括激励视频不可用、奖励无法领取、等待或重试。它不会伪造广告观看完成，也不解锁付费权益。

## 精准版处理范围

域名仅为 `api.zhihuifangdong.net`。请求必须是 GET，响应必须是 2xx、合法 JSON 且 `success: true`；类型不符或解析失败时原样放行。

| 接口 | 本次抓包观察 | 改写目标 |
| --- | --- | --- |
| `/core/adWhitelist/showAds` | `data` 为 `true` | 仅将布尔 `data` 设为 `false` |
| `/core/app/activity/appOpenAds` | `data.isAds` 已为 `false` | 为 `true` 时关闭；保留其他字段 |
| `/core/app/activity/bannerPicMore` | `data` 为包含两项的轮播数组 | 清空数组；保留响应外层字段 |

轮播内容包含官方推广/文章入口，清空后这些入口也不显示。本次 `appOpenAds` 已关闭但仍存在第三方 SDK 请求，因此精准版不保证阻止所有原生广告流量。

没有把 `platformPic`、`clickPic`、`clickPicMore` 纳入精准版：本次均为空对象，仅凭接口名称不足以确认非空时的全部用途。版本检查、消息、合同、房源、水电表、门锁、账户、银行卡、钱包、支付和提现接口都不在改写范围。

可选兜底包含本次实际出现的 16 个精确广告相关主机，覆盖穿山甲/GroMore、广点通、百度、快手、Sigmob 等请求。不封整个腾讯、百度、字节或 DCloud 域名，不拦智慧房东文件 CDN、微信、个推和 uniCloud 业务入口。它不是全网广告域名全集。

## 已执行的验证

离线测试结果：304 次脚本执行通过，其中包含边界用例与本次 HAR 的重放。HAR 共 220 条请求，精准正则命中 4 条（3 个接口，其中轮播出现两次），实际改写 3 条，已关闭的开屏开关保持原样。其余 71 条智慧房东主域名请求保持原样。可选兜底的 16 个主机在此 HAR 中匹配 93 条请求；这不是广告展示次数。

已检查错误状态、无效 JSON、类型变化、非 GET、相似路径、错误主机、重复执行和敏感业务路径。测试只在本地读取 HAR，不请求线上业务接口，不提交交易，也不上传 HAR。

```sh
# 无私人数据的合成测试
node rewrites/QuantumultX/tests/zhihuifangdong.test.cjs

# 本地自备 HAR 的离线重放；不要把 HAR 加入 Git
node rewrites/QuantumultX/tests/zhihuifangdong.test.cjs /path/to/private-capture.har
```

**未在用户 iPhone/QX 内安装实测。** 离线结果不能证明广告界面全部消失或整条支付流程正常。网络规则也不一定消除本地缓存素材、广告占位与倒计时。

## 使用后验收与回退

添加并更新资源后，彻底退出智慧房东再重开，检查冷启动和首页轮播。检查账户、房源、水电表、门锁、钱包及已有银行卡页面能正常加载；无需为了测试而执行转账或提现。检查 QX 日志中的广告规则命中情况，但不要公开包含令牌、手机号或账务数据的原始日志。

仍有广告时先确认重写、MitM、证书信任及脚本资源下载正常，再测试可选兜底。已缓存内容可能仍短暂显示；不要为清广告直接卸载 App。SDK 加载卡住或其他 App 激励视频异常时先关闭可选兜底；业务页面异常时同时关闭精准版并重试。

## 仓库与隐私

本模块放在独立的 `rewrites/QuantumultX/`，不手改自动生成的 `QuantumultX/` 或 `Mihomo/` 目录，不改变既有分流策略。只提交规则、脚本、说明和合成测试。原始 HAR、Cookie、登录令牌、手机号、地址、银行卡、房源及钱包数据均不提交。

QX 语法依据：[官方示例配置](https://github.com/crossutility/Quantumult-X/blob/master/sample.conf)。

# 线报酷每日签到 · Quantumult X

在 Safari 登录一次，QX 会从线报酷用户中心取得本机登录状态。第一次手动签到后，QX 用记录的请求在**每天设备当地时间 09:00**执行，并通知结果。项目使用 MIT 许可。

## 多设备使用 GitHub 版本

将下面两行分别合并到现用配置对应的小节。使用同一份 iCloud 配置的设备只需添加一次；使用独立配置的设备分别添加。远程重写包含本站的 MitM 域名，定时任务和重写共用同一个脚本地址。每台设备开启重写、MitM 和定时任务，并分别完成首次登录与签到。

```ini
[rewrite_remote]
https://raw.githubusercontent.com/amudream/filter-rules/main/rewrites/QuantumultX/xianbao/xianbao-qx.snippet, tag=线报酷签到, update-interval=86400, opt-parser=false, enabled=true

[task_local]
0 9 * * * https://raw.githubusercontent.com/amudream/filter-rules/main/rewrites/QuantumultX/xianbao/xianbao-qx.js, tag=线报酷每日签到, enabled=true
```

## 安装本地文件版（可选）

1. 在 iPhone 的「文件」App 里，把同目录的 `xianbao-qx.js` 放到「我的 iPhone → Quantumult X → Scripts」或「iCloud 云盘 → Quantumult X → Scripts」。
2. 打开 `xianbao-qx.conf`，将重写规则、定时任务分别合并到现用配置的 `[rewrite_local]` 和 `[task_local]`。在 `[mitm]` 的 `hostname` 行末追加 `new.xianbao.fun`，多个域名用逗号分隔。这个文件是配置片段，整份导入会替换现用配置。
3. 启用 QX 隧道、重写和 MitM，确认这台设备已安装并信任 QX 的 MitM 证书。保持 QX 运行，允许它发送通知。[Quantumult X 官方配置示例](https://github.com/crossutility/Quantumult-X/blob/master/sample.conf)

## 第一次签到

1. 用 Safari 登录自己的账号，然后打开下方的「签到设置入口」。看到 QX 提示「已取得登录状态」后，在五分钟内点用户中心右上角的「签到」。如果网站先要求登录，登录完成后再打开一次设置入口。[登录线报酷](https://new.xianbao.fun/login.html) · [签到设置入口](https://new.xianbao.fun/Ucenter?qx_setup=1)
2. 等到「已记录签到请求」后，在 QX 的定时任务中手动运行一次「线报酷每日签到」。看到「签到成功」或「今日已签到」即可。今天已经在别处签过、按钮无法再点时，可等次日再完成首次设置。[线报酷官方签到说明](https://new.xianbao.fun/docs/jifen.html)
3. 以后每天自动运行。在网页重新登录后，进入同一域名的用户中心即可更新 Cookie。切换账号后，需为新账号手动签到一次。

## 怎样看通知

| QX 通知 | 含义和处理方法 |
| --- | --- |
| 尚未记录签到请求 | 定时任务还没有可用的接口。用 Safari 重新打开设置入口，在五分钟内手动签到。如果网页已签到成功却始终没有记录，见下方的适配范围。 |
| 登录已过期 | 在 Safari 重新登录，再进入用户中心。 |
| 网站要求验证、拒绝访问或限制频率 | 打开网页查看站点提示，必要时手动完成当日签到。 |
| 签到结果待确认 | 网站响应没有明确说明签到结果。在用户中心核对当天状态。 |
| 今日已签到 | 网站明确回复已签，或本机已保存该账号当天的成功回执。当天按北京时间划分。 |

## 适配范围

线报酷公开文档说明了签到入口，开放 API 参考里没有公布签到方法。本项目从本人首次操作中识别接口，支持用户中心发起的同域 GET、空 POST、表单 POST 和 JSON POST。带正文的请求必须包含可识别的签到动作；空正文请求还需要网站明确回复签到结果。首次学习期间请留在用户中心。[开放 API 参考](https://new.xianbao.fun/docs/api-reference.html)

只有本机 QX 的持久存储保存账号的登录 Cookie 和签到设置，定时任务只向 `https://new.xianbao.fun` 发请求。网页验证码、动态签名、一次性令牌，以及无法识别的签到格式需要在网站上处理。如果需要适配新格式，可提供请求方法、路径、参数**名称**和脱敏后的签到提示，省略 Cookie、令牌和参数值。

随附测试使用模拟请求和响应，覆盖 QX 的重写与定时任务入口。真实账号积分到账和 iPhone 后台调度需在安装后核对。开发者可在项目目录运行 `node --test xianbao-qx.test.cjs`。

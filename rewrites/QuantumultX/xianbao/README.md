# 线报酷每日签到 · Quantumult X

每天设备当地时间 **09:00**，QX 使用本机已保存的登录状态，查询线报酷用户中心的当天记录。如果今天已经签到，会直接通知；如果尚未签到且账号已开放签到，会提交一次签到。通知从当天的「每日签到」积分流水读取奖励，网站提供余额时一并显示。积分流水暂时不可用时，通知仍会报告签到结果，当天再次运行可补查积分。旧版已取得的登录状态可以直接使用。

## GitHub 多设备安装

将下面两行分别合并到现用配置对应的小节。使用同一份 iCloud 配置的设备只需添加一次；独立配置的设备分别添加。

```ini
[rewrite_remote]
https://raw.githubusercontent.com/amudream/filter-rules/main/rewrites/QuantumultX/xianbao/xianbao-qx.snippet?v=3, tag=线报酷签到, update-interval=86400, opt-parser=false, enabled=true

[task_local]
0 9 * * * https://raw.githubusercontent.com/amudream/filter-rules/main/rewrites/QuantumultX/xianbao/xianbao-qx.js?v=3, tag=线报酷每日签到, enabled=true
```

在每台设备上启用 QX 隧道、重写、MitM、定时任务和通知，并安装且信任该设备的 QX 证书。在 Safari 登录自己的账号后打开一次设置入口。看到「自动签到已就绪」后，可以直接运行 QX 定时任务或等到次日 09:00。[打开设置入口](https://new.xianbao.fun/Ucenter?qx_setup=1)

## 本地文件安装

把同目录的 JS 文件放进「Quantumult X → Scripts」，然后把配置片段中的重写、任务和域名分别合并到现用配置的同名小节。已有的 hostname 行只需追加线报酷域名。[QX 官方配置示例](https://github.com/crossutility/Quantumult-X/blob/master/sample.conf)

## 运行与验证

任务每次从站点取得当次请求令牌，读取用户中心的签到状态，再按需调用网页签到按钮使用的接口。登录失效时重新登录并打开设置入口。网站要求验证时，QX 会通知用户在网页处理。登录 Cookie 保存在各设备的 QX 存储中，脚本仅向线报酷主站发送请求，每次运行的临时令牌不写入脚本存储。

测试命令为 `node --test xianbao-qx.test.cjs`。项目使用 MIT 许可。[线报酷官方签到说明](https://new.xianbao.fun/docs/jifen.html)

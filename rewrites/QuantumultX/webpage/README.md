# WebPage 网页广告过滤（Quantumult X）

独立、可选模块。兼容仓库现有分流和签到规则，不改变默认代理策略。
版本 1.1.0（2026-12-18）。所有修改只限广告，保留正常站点功能。

## 安装

1. 在 Quantumult X 的「重写资源」添加以下链接：

   `https://raw.githubusercontent.com/amudream/filter-rules/main/rewrites/QuantumultX/webpage/WebPage.snippet`

2. 打开重写和 MITM；确认 QX 生成的本机 CA 证书已安装并设置为完全信任。
3. 可选：在「分流资源」添加以下广告域名列表，策略为 reject，排在更宽泛的代理／直连规则之前：

   `https://raw.githubusercontent.com/amudream/filter-rules/main/rewrites/QuantumultX/webpage/WebPage-ads.list`

   此列表对全部域名请求生效，而非仅在目标站点生效。已有成熟去广告分流可先不添加。
4. 更新资源、刷新页面；每个组件均可单独关闭，必要时禁用本模块。

手动合并配置时可以使用：

```ini
[filter_remote]
https://raw.githubusercontent.com/amudream/filter-rules/main/rewrites/QuantumultX/webpage/WebPage-ads.list, tag=WebPage-Ads, force-policy=reject, update-interval=86400, opt-parser=false, inserted-resource=true, enabled=false

[rewrite_remote]
https://raw.githubusercontent.com/amudream/filter-rules/main/rewrites/QuantumultX/webpage/WebPage.snippet, tag=WebPage, update-interval=86400, opt-parser=false, enabled=true
```

不要用示例覆盖完整配置；不要重复添加同一个资源。
仅使用上述仓库链接，不需要额外导入第三方大型脚本。

## 网站覆盖（非实测效果结论）

| 域名 | 专项处理 | 证据 |
|---|---|---|
| 123av.com | 指定尺寸广告位、已知覆盖层 | EasyList；uAssets 弹窗记录 |
| e-hentai.org | 特定表格广告位 | EasyList |
| hanime1.me | 特定列表、侧栏及广告位 | Adblock4limbo / AdGuard |
| javdb.com | 页面 APP 推广横幅 | Adblock4limbo |
| missav.ai | 特定广告位、短链广告 | Adblock4limbo / EasyList |
| pornhub.com（含 cn） | 明确广告接口、广告容器与流量网络 | Adblock4limbo / EasyList |
| wumaobi.com | 仅通用广告位及已知广告主机 | 尚未找到可靠的站点专项规则 |
| 18hlw.com / heiliao.com | 下载推广横幅、安装提示及符合广告判定的动态弹窗 | XiaoMan（MIT），主站域名迁移适配 |
| javranking.cc | 仅通用广告位及已知广告主机 | 同上 |

所有九个站点使用相同的基础广告位 CSS 和已知广告主机弹窗拦截。黑料网额外匹配新旧域名，并观察动态广告弹窗；对通用弹窗和遮罩不使用无条件隐藏。
仅严格匹配列明的域名和 www 子域名（Pornhub 额外包含 cn、m）；
不包含未知镜像、CDN 或其他子域名。

## 实现与风险边界

- QX 层只重写公开上游确认的明确广告接口；HTML 逻辑只处理指定域名、正常状态的 text/html 主文档，失败直接放行。
- 页面层按站点注入精确 CSS、只拦截打开已知广告主机的新窗口。不是全局禁用 window.open；不改变普通链接、浏览器跳转、年龄验证、登录、账号、支付、验证挑战、媒体文件。
- 不收集、存储或上传浏览记录、Cookie 或账号数据；不修改响应头、CSP、安全验证。声明 CSP 的网站可能阻止内联 CSS/JS，本模块不会绕过它。页面早于注入运行的弹窗或同域广告可能仍存在。
- 可选分流规则不需要 MITM；可能影响其他使用这些广告服务的页面，因此单独提供且默认在配置示例中关闭。
- 未直接访问真实网站或在 iPhone 上运行 QX，不能承诺完整覆盖或无误拦。仍仅有通用规则的两个站点（wumaobi.com、javranking.cc）未进行现场验证。

## 更新与验证

上游及许可见 [SOURCES.md](SOURCES.md)。
有新广告时先确认网址、请求或广告元素的最小匹配范围，再增加规则；避免使用泛域名、大范围 CSS 和无条件跳转拦截。
离线回归：

```sh
node --check rewrites/QuantumultX/webpage/webpage.js
node --test rewrites/QuantumultX/webpage/tests/webpage.test.cjs
```

iPhone 验收流程：检查规则命中、主页和详情页加载、正常导航、图片及媒体请求是否受影响、登录与验证是否仍正常。遇到问题先关闭 WebPage 重写，再单独关闭可选广告分流以定位。

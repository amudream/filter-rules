# WebPage 来源与许可

仅引用公开上游的广告过滤数据，未取得或复制私有 WebPage 插件，也不加载任何第三方运行时脚本。
以下版本为编写时实际核对的提交。

## EasyList

- 作者：[The EasyList authors](https://easylist.to/)。
- 源文件：[adult_specific_hide.txt @ 28fae3d](https://github.com/easylist/easylist/blob/28fae3d9aded0398a10fb2a1aec4f935b9c7da2d/easylist_adult/adult_specific_hide.txt)。
- 改编数据：123av 的广告位及特定覆盖层、E-Hentai 的特定表格广告位、Pornhub 的 .sideAds 以及 ads.trafficjunky.net 广告主机。
- 改动：只摘选具体规则，转换为原生 CSS / QX HOST 规则，并按目标域名限定生效范围。
- 原数据双许可 GPL-3.0-or-later / CC BY-SA 3.0-or-later；本模块中这些改编规则数据使用 [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/) 许可（[上游许可说明](https://easylist.to/pages/licence.html)）。此项不改变仓库其他文件的许可。

## Adblock4limbo

- 作者：毒奶博主（limbopro）。[MIT 许可原文](LICENSE-Adblock4limbo)。
- 版本：b19a10d3d39fd6ac936761ee32acedfb2fae4301。
- 对照来源：
  - [Hanime1 CSS](https://github.com/limbopro/Adblock4limbo/blob/b19a10d3d39fd6ac936761ee32acedfb2fae4301/CSS/hanime1.me.css)
  - [JavDB CSS](https://github.com/limbopro/Adblock4limbo/blob/b19a10d3d39fd6ac936761ee32acedfb2fae4301/CSS/javdb.com.css)
  - [MissAV CSS](https://github.com/limbopro/Adblock4limbo/blob/b19a10d3d39fd6ac936761ee32acedfb2fae4301/CSS/missav.ai.css)
  - [Pornhub CSS](https://github.com/limbopro/Adblock4limbo/blob/b19a10d3d39fd6ac936761ee32acedfb2fae4301/CSS/pornhub.com.css)
  - [广告主机列表](https://github.com/limbopro/Adblock4limbo/blob/b19a10d3d39fd6ac936761ee32acedfb2fae4301/Adblock4limbo.list)
  - [QX 示例中的广告 URL](https://github.com/limbopro/Adblock4limbo/blob/b19a10d3d39fd6ac936761ee32acedfb2fae4301/QuantumultX/rewrite/sample.conf)
- 改动：从 CSS 中仅选广告容器规则；不继承年龄验证、反广告检测、分享、重定向等非广告处理；筛选广告主机作为可选分流，并将广告 URL 限到明确路径。保留 MIT 许可声明。

## 其他对照

- [AdGuard Chinese Filter](https://github.com/AdguardTeam/AdguardFilters/blob/2ccb2e0c78733b011ed1e5d61f8ac682af6fdd69/ChineseFilter/sections/specific.txt)：核对 Hanime1 的 CSS 规则与现有 MIT 项目一致。未引入其脚本片段。
- [uAssets](https://github.com/uBlockOrigin/uAssets/blob/7092fe0531a5e6d1d1bdf0284be52ddf7923aa87/filters/filters-2026.txt)：核对 123av 有弹窗处理记录。本实现自行编写仅拦截明确广告目标的 JS，不移植通用弹窗禁用脚本。
- [Quantumult X 官方示例](https://github.com/crossutility/Quantumult-X/blob/master/sample.conf)：配置语法参考。

通用 CSS、响应类型守卫、只限制已知广告主机的弹窗处理及回归测试为本模块自行实现。


## XiaoMan / HeiLiao（v1.1.0）

- 作者：[CaoXiaoMann](https://github.com/CaoXiaoMann/XiaoMan)，MIT，保留 [原许可](LICENSE-XiaoMan)。
- 参考提交：[9cb3a414](https://github.com/CaoXiaoMann/XiaoMan/tree/9cb3a414a5269fac1e16930b8cb330aad9d8bf6a/Surge/Scripts/HeiLiao)。
- 参考新旧域名及明确的安装/下载推广容器，重新实现动态弹窗识别。仅对已知广告链接或明确的推广文案设置隐藏标记；不复制无条件隐藏通用弹窗、遮罩以及每 200ms 持续轮询的实现。只处理网页，不引入 App API 修改。

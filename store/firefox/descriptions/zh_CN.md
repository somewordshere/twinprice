**直接在原价旁边，看到外币价格换算成你的货币是多少。**

打开使用其他货币的商店，Twinprice 会找到价格、提议换算，并在你确认之前显示汇率。每个换算后的金额都显示在原价旁边，因此你始终能看到商店实际收取的金额。

适用于 Windows、macOS 和 Linux 上的 Firefox，以及 **Android 版 Firefox**。

**可以换算的内容**

- 一键换算**页面上的所有价格**
- **你选中的单个价格**，使用旁边出现的按钮，或在电脑上使用右键菜单
- 你在工具栏弹出窗口中输入的**任意金额**

**货币**

- 可换算为 160 多种货币，支持按代码或名称搜索
- 自动从页面检测 54 种货币
- 格式正确，例如日元不带小数，第纳尔保留三位小数

**为真实的商店而设计**

- 能处理复杂的价格布局，并针对 Allegro、Digitec、Trendyol 和 tap.az 等商店做了修复
- 能识别现代商店页面上稍后加载的价格
- 只在你选择的商店自动换算
- 撤销后，页面会完全恢复原样
- 可以在你不想用的网站上关闭
- 电脑上的键盘快捷键：Ctrl+Shift+Y（Mac 上为 Command+Shift+Y）
- 界面支持 22 种语言：English、Čeština、Deutsch、Español (España)、Español (Latinoamérica)、Français、Bahasa Indonesia、Italiano、Bahasa Melayu、Nederlands、Polski、Português (Brasil)、Română、ไทย、Türkçe、Українська、O‘zbekcha、Tiếng Việt、日本語、한국어、简体中文和繁體中文

**为什么 Firefox 要求访问所有网站并列出网站内容**

价格可能出现在任何商店中，因此 Twinprice 需要读取你打开的页面才能发现价格。它**只在你的设备上**读取页面。页面内容、价格和你访问的网站永远不会离开你的浏览器。唯一发送出去的是一个三字母货币代码（例如 EUR），用于获取当天的参考汇率。唯一的例外是**报告此网站**：当页面无法换算而你点击它时，会将网站名称（例如 shop.example）、失败原因、你的目标货币以及 Twinprice 版本、浏览器和语言发送到 twinprice.com，并作为公开的 GitHub issue 发布，以便修复问题。第一次使用时，Firefox 会征求你的许可。没有广告、分析或跟踪。

**关于汇率**

参考汇率来自 [Frankfurter](https://frankfurter.dev/)，它在每个工作日发布欧洲中央银行的汇率。这些汇率用于比较价格，并不是你的银行或银行卡实际收取的汇率，也不包含手续费。

**限制**

图片中的价格和某些嵌入框架中的价格无法换算。在不常见的布局上，你可能需要自己选择原货币。

**免费开源**

无需账户。采用 MIT 许可证，[源代码在 GitHub 上](https://github.com/somewordshere/twinprice)。阅读[隐私政策](https://twinprice.com/zh-CN/privacy/)或[使用指南](https://twinprice.com/zh-CN/guide/)。

> 如果 Twinprice 对你有帮助，留下一条简短的评价可以帮助其他购物者找到它。

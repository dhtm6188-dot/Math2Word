# Math2Word

[English](README.en.md) · [AGPL-3.0-only](LICENSE) · [商业授权](COMMERCIAL.md) · [参与贡献](CONTRIBUTING.md)

把中英文推导、AI 回答里的 LaTeX 和图片中的公式整理成 **可在 Word 里继续编辑的公式**。文字转换在本机完成，无需账号或 API Key。图片转写可选用 Mathpix 或自定义视觉模型，支持二次核验。

**双授权模式**　遵守 [AGPL 第 3 版](LICENSE) 即可免许可费使用。如需在闭源产品或在线服务中使用本项目且无法履行相应开源义务，请查看[商业授权说明](COMMERCIAL.md)。

**界面语言**　首次打开时，中文浏览器默认显示简体中文，其他浏览器默认显示英文。点击右上角的 **English** 或 **中文** 即可切换。浏览器会记住选择，已输入的正文和公式保持原样。

![债务与保险的边际效应，左侧为 LaTeX 源码，右侧为带上下大括号的条件期望](docs/workspace.png)

## 直接试改 Word 公式

无需安装程序即可下载下列 Word 样例。点击公式，试着修改一个下标、分子或矩阵元素。每份文档都由工作台从[内置 LaTeX 示例](static/examples.js)直接导出，展示排版和转换效果，无需调用图片识别服务。

| 下载 Word | 可以检查什么 |
| --- | --- |
| [债务与保险](docs/examples/debt-zh.docx) | 修改条件期望中的分母，观察两组上方标注和下方符号约束。 |
| [偏好理论证明](docs/examples/preferences-zh.docx) | 一段完整证明包含 29 条行内公式和 1 条独立公式，覆盖偏好关系、集合和等价推导。 |
| [约束最小二乘](docs/examples/constrained-zh.docx) | 修改分块矩阵中的元素，核对调整矩阵、约束偏差和公式编号 (3.1)、(3.2)。 |

| 偏好理论证明 | 约束最小二乘 |
| --- | --- |
| ![偏好理论正文与行内公式](docs/examples/preferences-zh-card.png) | ![分块矩阵与编号](docs/examples/constrained-zh-card.png) |

## 本地启动

请用 Python 3.11 和近期版本的 Chrome、Edge 或 Safari。首次安装需要联网。依赖包内含 Pandoc，无需安装 Office、完整 TeX 环境或 Node.js 即可运行应用。

macOS 或 Linux 在项目目录运行

```sh
python3.11 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
python app.py
```

Windows PowerShell 在项目目录运行

```powershell
py -3.11 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe app.py
```

打开 [本地工作台](http://127.0.0.1:8765/)，在顶部切换示例，再点击「导出 Word」。在终端按 Ctrl+C 停止服务。内置开发服务器只监听本机地址，请勿直接暴露到公网。

## 使用自己的内容

点击「清空」，粘贴带有 LaTeX 标记的文字。预览会实时更新。页面不保存历史，刷新前请复制或导出。

```tex
设样本量为 $n$，第 $i$ 个观测值为 \(x_i\)。样本均值为

\[
\bar{x} = \frac{1}{n}\sum_{i=1}^n x_i \tag{1}
\]
```

- 行内支持 `$…$` 和 `\(…\)`，独立公式支持 `$$…$$` 和 `\[…\]`。推荐显式标记公式。可直接粘贴单条 LaTeX 表达式。
- 正文按普通文本处理，不解析整篇 Markdown、HTML 或 LaTeX 工程。若 AI 对话只复制出排版后的字符，请改用能保留 LaTeX 的复制方式。
- 最多输入 30,000 字符，单条公式上限 12,000 字符。部分复杂宏、特殊环境或嵌套编号可能无法转换。预览和导出使用不同引擎，请核对最终结果。
- Word 文件含原生 Office Math 对象。导出前程序会核对公式数量。数量一致不能保证数学含义或每个符号都正确。

## 用自己的 API 识别图片

1. 点击页面右上角的 **API 设置**，选择一种识别方式并填写凭据。
2. 按需开启 **二次核验**。点击 **应用设置** 不会发送图片或调用服务。可选的接口测试需要确认，会向选定服务发送一张内置算式图，可能计费。
3. 切换到 **图片识别**，选择、拖入或粘贴一张图片。确认页面显示的接收服务后，再点击识别按钮。支持 PNG、JPEG 和 WebP，最大 10 MB、2000 万像素。
4. 识别结果会替换初始示例或追加到文末。可在正文中修改，再导出 Word。

| 识别方式 | 需要填写 | 适用接口 |
| --- | --- | --- |
| Mathpix | 自己的 App ID 和 App Key | [Mathpix OCR API](https://docs.mathpix.com/reference/post-v3-text)，程序固定调用 `https://api.mathpix.com/v3/text` |
| 自定义视觉模型 | 完整接口地址、模型名称和 API Key | 兼容 Chat Completions，支持 `image_url` 内嵌 PNG、非流式文本响应及 Bearer 认证。无需认证时密钥留空 |
| 环境变量 | 启动前按下文配置 | 配置有效时出现此选项，可替代手动填写视觉模型 |

例如，本机视觉服务地址可以是 `http://127.0.0.1:8000/v1/chat/completions`。远端地址请使用 HTTPS，填写服务商提供的完整接口路径，不要将密钥拼进地址。修改地址会清空对应的密钥输入框。

![Mathpix 初识别和独立视觉模型核验的配置界面](docs/api-settings.png)

### 二次核验

默认关闭。开启后，初次识别成功才会发出第二次请求。核验模型会同时收到处理后的图片和本次初稿，检查符号、上下标、分式、矩阵和编号。若初次识别使用 Mathpix，需另填视觉模型。若初次识别使用视觉模型，可以复用或另选一个。

核验不会自动改写正文。点击图片可放大，比较初稿与核验版后选择采用哪一版。关掉对比框后可从图片识别页再次打开。核验失败时可采用初稿，或选择 **仅重试核验**，无需重新调用初次识别服务。两次结果一致也可能存在错误。

### 密钥、隐私和费用

- 页面输入的配置仅放在当前标签页的运行内存中。刷新或关闭页面后需要重填，也可点击 **清除页面配置**。应用不会把输入的密钥写入浏览器存储或配置文件。
- 测试、识别或核验时，浏览器把对应服务的凭据交给本机 Python 服务，由本机代为请求。请只使用自己信任的本机实例与服务商。程序不会将编辑器中已有的正文发送给识别服务。
- 图片会校正方向、限制尺寸并重新编码，较大的 Mathpix 图片会进一步压缩。提供方可能保存输入或按请求收费。请先确认数据政策与账户额度，不要将真实凭据写入仓库、截图或 Issue。

### 可选的环境变量

如果经常使用同一视觉服务，可在启动前设置 `M2W_OCR_URL`、`M2W_OCR_MODEL`，需要认证时另设 `M2W_OCR_KEY`。环境密钥只发给环境变量指定的地址，网页不读取其值。清除页面配置不会删除环境变量，刷新后会恢复环境默认选项。

```sh
export M2W_OCR_URL=http://127.0.0.1:8000/v1/chat/completions
export M2W_OCR_MODEL=your-vision-model
python app.py
```

## 代码与验证

- `static/parser.js` 处理分隔符、行内公式、独立公式和编号。
- `static/app.js` 管理编辑、KaTeX 预览、图片选择与下载。
- `word_export.py` 将结构化段落直接交给 Pandoc，再调整 Word 的编号、字体和矩阵空单元格。
- `ocr.py` 负责可选的图片识别接口。`app.py` 提供本机服务。

开发测试额外需要 Node.js。以下测试无需连接真实识别服务。

```sh
node tests/parser.cjs
node tests/i18n.cjs
python -m unittest discover -s tests -v
```

## 许可证与商业授权

Copyright © 2026 Math2Word contributors.

Math2Word 源自顶见公式识别的混排解析与 Word 导出代码。项目自有部分提供两种授权途径。

| 使用场景 | 如何获得授权 |
| --- | --- |
| 本地写作、教学、科研或企业办公 | 可按 [AGPL-3.0-only](LICENSE) 免费使用。普通文档不会仅因使用本工具生成就必须公开。 |
| 分发本项目或受许可约束的修改版 | 按 AGPL 保留声明，履行适用的许可和源码提供义务。可以收费。 |
| 修改程序后通过网络提供交互服务 | 按第 13 条向所有与修改版远程交互的用户显著提供免费获取该版本完整对应源码的途径。 |
| 需要保留受上述义务约束的代码为闭源 | 可[洽谈付费商业授权](COMMERCIAL.md)，使用范围和费用由双方书面约定。 |

开源授权仅适用 GNU AGPL 第 3 版。完整条款见 [LICENSE](LICENSE)。商业授权须另行取得，请联系 **[dht6331@163.com](mailto:dht6331@163.com)**。KaTeX、Pandoc 等组件各自适用[第三方许可](THIRD_PARTY.md)。

欢迎通过 Issue 提交脱敏的公式样例、报告错误或建议新功能。提交代码前请阅读[贡献说明](CONTRIBUTING.md)。

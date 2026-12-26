// Copyright (c) 2026 Math2Word contributors
// SPDX-License-Identifier: AGPL-3.0-only
// Separate commercial terms available. See LICENSE and COMMERCIAL.md.

"use strict";

const i18n = (() => {
    const key = "math2word.lang";
    function preferred(saved) {
        return saved === "zh" ? "zh" : "en";
    }

    let saved;
    try { saved = localStorage.getItem(key); } catch { /* Storage can be disabled. */ }
    let lang = preferred(saved);

    // Only bind explicit interface labels, never editor contents or API input values.
    function bind(root) {
        const labels = [];
        for (const attr of ["", "aria-label", "alt", "placeholder"]) {
            const zh = attr ? "data-zh-" + attr : "data-zh";
            for (const node of root.querySelectorAll("[" + zh + "]")) {
                const english = attr ? node.getAttribute(attr) : node.textContent;
                const chinese = node.getAttribute(zh);
                labels.push(() => {
                    const value = lang === "zh" ? chinese : english;
                    if (attr) node.setAttribute(attr, value);
                    else node.textContent = value;
                });
            }
        }
        const button = root.getElementById("language");
        function render() {
            root.documentElement.lang = lang === "zh" ? "zh-CN" : "en";
            button.lang = lang === "zh" ? "en" : "zh-CN";
            button.querySelector("span").textContent = lang === "zh" ? "English" : "中文";
            button.setAttribute("aria-label", lang === "zh" ? "Switch to English" : "切换到中文");
            labels.forEach(update => update());
        }
        render();
        return () => {
            lang = lang === "zh" ? "en" : "zh";
            try { localStorage.setItem(key, lang); } catch { /* Use this tab only. */ }
            render();
        };
    }

    const english = {
        "下载约 131 MB 识别模型和运行组件到浏览器？图片不会上传。": "Download about 131 MB of model and runtime files to this browser? Your image stays on this device.",
        "浏览器版不提供云端接口。": "Cloud services are unavailable in the browser edition.",
        "模型缓存不可用，请刷新后重新下载。": "The cached model is unavailable. Reload to download it again.",
        "模型下载失败，请检查网络和浏览器存储空间后重试。": "Download failed. Check your connection and browser storage, then retry.",
        "浏览器识别失败，请换用新版 Chrome 或缩小选区。": "Recognition failed. Try a smaller crop or a recent version of Chrome.",
        "当前浏览器不支持图片识别，文字转 Word 仍可使用。": "Image OCR is unavailable in this browser. You can still export text to Word.",
        "图片识别不可用": "OCR unavailable",
        "正在检查模型…": "Checking model…",
        "请更新 requirements.txt 中的依赖": "Install the updated requirements.txt",
        "已就绪 · 离线": "Ready · Offline",
        "正在下载…": "Downloading…",
        "需要首次下载": "One-time download",
        "无法读取本地模型状态，请重启本地服务。": "Cannot read model status. Restart the local server.",
        "从 Hugging Face 下载约 120 MB 模型到本机？此操作不会上传图片。": "Download about 120 MB from Hugging Face? Your image will not be uploaded.",
        "无法载入示例图片。": "Could not load the sample image.",
        "识别选中公式": "Recognize selection",
        "本地识别": "Recognize locally",
        "框选仅用于本地识别。API 将收到整张原图，继续吗？": "Cropping is local only. The API will receive the full image. Continue?",
        "正在本机识别公式…": "Reading the equation on this computer…",
        "已插入初稿。请对照原图核对，可在「文字与公式」中修改。": "Draft inserted. Compare it with the image and edit in Text & math.",
        "选区无效，请重新框选。": "Select a larger area around the equation.",
        "模型正在下载，请稍候。": "The model is downloading. Please wait.",
        "模型文件校验失败，请重新下载。": "Model verification failed. Download it again.",
        "下载失败，请检查网络和磁盘空间，或按 README 离线安装模型。": "Download failed. Check your network and disk space or follow the offline setup in the README.",
        "未找到清晰公式，请框选一条公式后重试。": "No clear equation found. Select one formula and try again.",
        "未得到完整公式，请缩小选区或换一张更清晰的图片。": "Incomplete result. Try a tighter crop or a clearer image.",
        "请先下载本地模型或检查本地依赖。": "Download the model or check your local dependencies first.",
        "本机正在识别另一张图片，请稍后重试。": "Another image is being processed. Try again shortly.",
        "本地识别失败，请检查模型、运行环境或图片。": "Local recognition failed. Check the model, dependencies and input image.",
        "输入内容后将在这里预览。": "Your preview will appear here.",
        "红色部分无法预览，导出时将尝试转换，请核对结果。": "Check the expressions in red after export. They could not be previewed.",
        "更换图片会清除未采用的核验结果，继续吗？": "Replace this image and discard the pending review?",
        "请选择 10 MB 以内的 PNG、JPEG 或 WebP 图片。": "Choose a PNG, JPEG or WebP image up to 10 MB.",
        "无法连接本地服务，请检查它是否已启动。": "Make sure the local server is running and try again.",
        "未连接到本地服务。": "Could not connect to the local server.",
        "粘贴后内容超过 30000 字符，请分次导出。": "This paste would exceed 30,000 characters. Export in smaller batches.",
        "清空当前内容？": "Clear the current content?",
        "用示例替换现有内容？": "Replace the current content with the example?",
        "源码已复制。": "Source copied.",
        "请按 Ctrl / Cmd + C 复制。": "Press Ctrl+C or Cmd+C to copy.",
        "正在生成 Word…": "Creating the Word document…",
        "请填写有效的{field}。": "Enter a valid value for {field}.",
        "请填写完整 HTTPS 接口地址，不含账号或参数。本机可用 HTTP。": "Enter a full HTTPS endpoint without credentials or query parameters. Localhost may use HTTP.",
        "环境变量中的视觉模型": "the configured server model",
        "识别 + 二次核验": "Recognition and review",
        "单次识别": "Single pass",
        "尚未设置识别服务": "No provider selected",
        "打开 API 设置，填写 Mathpix 凭据或视觉模型信息。文字转 Word 无需配置。": "Choose Mathpix or a vision model in API settings. Text export needs no setup.",
        "图片将发送至 {first}。图片和初稿还将发送至 {second} 核验，共两次请求。可能产生费用。": "The image goes to {first}. The image and draft then go to {second} for review. Both requests may incur fees.",
        "图片将发送至 {first}。结果将替换示例或追加到正文。可能产生费用。": "The image goes to {first}. The result replaces the example or appends to your text. Fees may apply.",
        "识别并核验": "Recognize and review",
        "识别并追加到正文": "Recognize and insert",
        "API 设置已在当前页面生效。": "API settings applied to this tab.",
        "已清除本页设置。环境变量请在启动服务的终端中管理。": "Tab settings cleared. Manage environment variables in the server terminal.",
        "将向 {service} 发送一张内置算式图，可能产生费用。继续测试吗？": "Send a sample equation image to {service}? This test may incur a fee.",
        "测试中…": "Testing…",
        "已收到有效结果": "Test passed",
        "追加后超出长度限制，识别结果已单独下载。": "The result exceeds the editor limit. Downloaded it as a separate file.",
        "核验失败。{reason} 初稿已保留。": "Review failed. {reason} Your draft is still available.",
        "两次结果一致，请对照原图检查。": "Both versions match. Check the result against the image.",
        "两次结果不同，请对照原图选择要写入正文的版本。": "The versions differ. Compare them with the image and choose one to insert.",
        "采用结果": "Use result",
        "采用初稿": "Use draft",
        "重新识别会替换上次核验结果，并可能再次计费。继续吗？": "Run recognition again? This replaces the last review and may cost extra.",
        "1 / 2　正在识别图片…": "1 / 2 · Reading the image…",
        "正在识别图片…": "Reading the image…",
        "2 / 2　正在对照原图核验初稿…": "2 / 2 · Checking the draft against the image…",
        "核验结果待选择。": "Choose a version to insert.",
        "将向 {service} 重发原图和初稿，可能产生费用。继续吗？": "Resend the image and draft to {service}? This may incur another fee.",

        // Parser and local API messages. Only translate status text, never model output.
        "未转换公式": "Unconverted equation",
        "请先粘贴内容或 LaTeX 源码。": "Paste text or LaTeX first.",
        "内容过长，请拆成多条记录。": "Split the input into smaller sections.",
        "源码包含不支持的命令。": "The source contains an unsupported command.",
        "有公式未闭合，请检查括号和分隔符。": "An equation is incomplete. Check braces and math delimiters.",
        "请求过大，请拆分内容。": "Request too large. Split the content and try again.",
        "请检查请求格式。": "Check the request format.",
        "处理失败，请检查输入格式和本地安装。": "Processing failed. Check your input and local installation.",
        "请检查 API 设置，补全必填项并确认长度。": "Check the required API fields and their length.",
        "请检查密钥或 App ID，不能包含空格、换行或中文。": "Use only printable ASCII characters without spaces in keys and App IDs.",
        "请检查 API 设置。": "Check your API settings.",
        "尚未配置图片识别，请打开 API 设置。": "Set up image recognition in API settings.",
        "请选择 Mathpix 或自定义视觉模型。": "Select Mathpix or a custom vision model.",
        "请填写完整 HTTPS 接口地址，不含账号、参数或片段。本机可用 HTTP。": "Use a full HTTPS endpoint without credentials, parameters or fragments. Localhost may use HTTP.",
        "请选择 2000 万像素以内的静态图片。": "Select a still image up to 20 megapixels.",
        "图片压缩后仍过大，请裁剪后重试。": "The compressed image is still too large. Crop it and try again.",
        "无法读取图片，请选择 PNG、JPEG 或 WebP。": "Could not read this image. Choose PNG, JPEG or WebP.",
        "二次核验需要支持图片的视觉模型。": "Review requires a model that accepts images.",
        "认证失败，请检查密钥、App ID 或模型权限。": "Authentication failed. Check your key, App ID and model access.",
        "服务额度不足或请求过快，请检查账户后重试。": "Check your quota or rate limit and try again later.",
        "请检查完整接口地址、模型名称和图片输入支持。": "Check the endpoint, model name and support for image input.",
        "识别服务暂时不可用，请稍后重试。": "The provider is unavailable. Try again later.",
        "服务未能识别图片，请检查配置或裁剪后重试。": "Recognition failed. Check your settings or crop the image.",
        "模型未返回完整内容，请裁剪图片后重试。": "The result was cut off. Crop the image and try again.",
        "结果为空或超出长度限制，请裁剪图片后重试。": "The result is empty or too long. Crop the image and try again.",
        "服务返回了敏感信息，已拦截。请检查接口。": "The response contained sensitive information and was blocked. Check the endpoint.",
        "核验需要完整的初次识别结果。": "Review requires a complete draft.",
        "请求超时，请稍后重试。": "The request timed out. Try again later.",
        "无法读取结果，请检查网络、服务地址及接口格式。": "Could not read the response. Check your network, endpoint and response format.",
        "本次所选公式总长度过长，请分批导出": "The equations are too long. Export in smaller batches.",
        "本次所选行内内容过多，请分批导出": "Too many inline elements. Export in smaller batches.",
        "本次所选正文总长度过长，请分批导出": "The text is too long. Export in smaller batches.",
        "本次所选内容块过多，请分批导出": "Too many blocks. Export in smaller batches.",
        "Word 文件结构不完整": "The Word file is incomplete.",
        "部分公式无法转换为 Word 原生格式": "Some equations could not be converted to Word equations.",
        "生成的 Word 文件异常": "The Word file could not be created.",
        "转换失败，请检查 Pandoc 安装或拆分内容。": "Conversion failed. Check Pandoc or split the content.",
        "部分公式无法转为 Word 原生格式，请检查 LaTeX 命令。": "Some equations could not be converted. Check the LaTeX commands.",
        "Word 公式数量与预览不一致，请检查公式。": "The Word equation count differs from the preview. Check your equations.",
        "未能完整导出正文，请拆分内容。": "Some text could not be exported. Try smaller sections."
    };

    function englishStatus(source) {
        if (Object.hasOwn(english, source)) return english[source];
        const equation = source.match(/^第 (\d+) 条公式(.+)$/);
        if (equation) {
            const descriptions = {
                "格式不正确":"has an invalid format", "为空":"is empty", "过长":"is too long",
                "包含无效字符":"contains invalid characters", "包含不允许的命令":"contains a disallowed command",
                "括号不完整，请先校正":"has unbalanced braces"
            };
            return "Equation " + equation[1] + " " + (descriptions[equation[2]] || "is invalid") + ".";
        }
        if (/^第 \d+ 张记录/.test(source)) {
            const numbers = source.match(/\d+/g);
            const where = numbers.map((n,i) => ["Section ", "block ", "item "][i] + n).join(", ");
            const reason = source.includes("过长") ? "is too long" : source.includes("空") || source.includes("没有") ? "is empty" : "contains invalid or unsupported content";
            return where + " " + reason + ".";
        }
        if (/^请选择 1—\d+ 张记录$/.test(source)) return "Select between 1 and " + source.match(/—(\d+)/)[1] + " sections.";
        return source;
    }

    function t(source, values = {}) {
        const text = lang === "zh" ? source : englishStatus(source);
        return text.replace(/\{(\w+)\}/g, (match, name) => Object.hasOwn(values, name) ? values[name] : match);
    }
    function count(n, exported = false) {
        if (lang === "zh") return exported ? "Word 已生成，含 " + n + " 条可编辑公式。" : n + " 条公式";
        const noun = n === 1 ? "equation" : "equations";
        return exported ? "Word document created with " + n + " editable " + noun + "." : n + " " + noun;
    }
    return {bind, preferred, t, count, get lang() { return lang; }};
})();
if (typeof module !== "undefined") module.exports = i18n;

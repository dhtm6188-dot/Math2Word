// Copyright (c) 2026 Math2Word contributors
// SPDX-License-Identifier: AGPL-3.0-only
// Separate commercial terms available. See LICENSE and COMMERCIAL.md.

"use strict";
const $ = id => document.getElementById(id);
const {t} = i18n;
const web = window.browserTools;
let exampleId = null;
const exampleButtons = document.querySelectorAll("[data-example]");
function selectExample(id) {
    if (!id && !exampleId) return;
    exampleId = id;
    for (const button of exampleButtons) {
        button.setAttribute("aria-pressed", String(button.dataset.example === id));
    }
    if (!id) return;
    $("source").value = examples[id][i18n.lang];
    $("source").scrollTop = $("preview").scrollTop = 0;
    preview();
}
let feedback, stage;
let file, busy = false,
    pending;

function notify(text, error = false) {
    feedback = {text, error};
    $("feedback").textContent = t(text);
    $("feedback").classList.toggle("error", error);
}

function renderMath(node, latex, display) {
    try {
        const wrapper = document.createElement("span");
        katex.render(latex, wrapper, {
            displayMode: display,
            output: "mathml",
            trust: false,
            maxExpand: 500,
            maxSize: 30,
            strict: "ignore"
        });
        const math = wrapper.querySelector("math");
        // MathML Core browsers may ignore mathvariant="double-struck".
        const variants = {C:"ℂ", H:"ℍ", N:"ℕ", P:"ℙ", Q:"ℚ", R:"ℝ", Z:"ℤ"};
        for (const mi of math.querySelectorAll('mi[mathvariant="double-struck"]')) {
            mi.textContent = mi.textContent.replace(/[A-Z]/g, c =>
                variants[c] || String.fromCodePoint(0x1D538 + c.charCodeAt(0) - 65));
            mi.setAttribute("mathvariant", "normal");
        }
        node.append(math);
        return true;
    } catch {
        const code = document.createElement("code");
        code.className = "invalid";
        code.textContent = latex;
        node.append(code);
        return false;
    }
}

// Fit display equations to the preview column. Very long expressions can still scroll.
function fitEquations() {
    for (const row of $("preview").querySelectorAll(".math")) {
        const math = row.querySelector("math");
        if (!math || !row.clientWidth) continue;
        math.style.fontSize = "";
        const width = row.clientWidth - (row.querySelector(".number")?.offsetWidth || 0)
            - (row.children.length > 1 ? parseFloat(getComputedStyle(row).columnGap) : 0);
        const natural = math.getBoundingClientRect().width;
        if (natural > width) {
            const size = parseFloat(getComputedStyle(math).fontSize);
            math.style.fontSize = Math.max(13, Math.floor(size * (width - 2) / natural)) + "px";
        }
    }
}
new ResizeObserver(fitEquations).observe($("preview"));

function preview() {
    clearTimeout(pending);
    const doc = sourceDocument($("source").value);
    $("count").textContent = $("source").value.length + " / 30000";
    $("total").textContent = i18n.count(doc.formulas);
    $("preview").replaceChildren();
    let valid = true;
    for (const block of doc.blocks) {
        const row = document.createElement("div");
        if (block.first_line_indent) row.className = "indent";
        if (block.type === "formula") {
            row.className = "math";
            valid = renderMath(row, block.latex, true) && valid;
            if (block.label) {
                const label = document.createElement("span");
                label.className = "number";
                label.textContent = "(" + block.label + ")";
                row.append(label);
            }
        } else if (block.runs) {
            for (const run of block.runs) {
                if (run.type === "text") row.append(run.text);
                else valid = renderMath(row, run.latex, false) && valid;
            }
        } else row.textContent = block.text || t("未转换公式");
        $("preview").append(row);
    }
    fitEquations();
    if (!doc.ok) $("preview").textContent = t(doc.source ? doc.message : "输入内容后将在这里预览。");
    if (doc.unresolved.length || !doc.ok) notify(doc.source ? doc.message : "", true);
    else notify(valid ? "" : "红色部分无法预览，导出时将尝试转换，请核对结果。", !valid);
    return doc;
}

function tab(photo) {
    $("editor").hidden = photo;
    $("upload").hidden = !photo;
    $("edit").setAttribute("aria-pressed", String(!photo));
    $("photo").setAttribute("aria-pressed", String(photo));
}

function select(image) {
    if (!image || busy || document.querySelector("dialog[open]")) return;
    $("file").value = "";
    if (last && !confirm(t("更换图片会清除未采用的核验结果，继续吗？"))) return;
    discardResult();
    localImage.reset();
    tab(true);
    if (file) URL.revokeObjectURL($("thumb").src);
    file = null;
    refreshRoute();
    $("thumb").hidden = true;
    $("recognize").disabled = true;
    if (!["image/jpeg", "image/png", "image/webp"].includes(image.type) || image.size > 10 * 1024 * 1024)
        return notify("请选择 10 MB 以内的 PNG、JPEG 或 WebP 图片。", true);
    file = image;
    $("thumb").src = URL.createObjectURL(file);
    $("thumb").hidden = false;
    refreshRoute();
    notify("");
}
async function post(url, body, json = false) {
    if (web) throw new Error("浏览器版不提供云端接口。");
    const headers = {
        "X-Math2Word": "1"
    };
    if (json) headers["Content-Type"] = "application/json";
    let response;
    try {
        response = await fetch(url, {
            method: "POST",
            headers,
            body
        });
    } catch {
        throw new Error("无法连接本地服务，请检查它是否已启动。");
    }
    if (!response.ok) throw new Error((await response.json()).error);
    return response;
}
$("source").oninput = () => {
    selectExample(null);
    clearTimeout(pending);
    pending = setTimeout(preview, 150);
};
$("source").onpaste = e => {
    if (!e.clipboardData.files.length && exampleId && $("source").selectionStart === $("source").selectionEnd) {
        $("source").select();
    }
    if (!e.clipboardData.files.length && $("source").value.length - ($("source").selectionEnd - $("source").selectionStart) + e.clipboardData.getData("text/plain").length > 30000) {
        e.preventDefault();
        notify("粘贴后内容超过 30000 字符，请分次导出。", true);
    }
};
$("edit").onclick = () => tab(false);
$("photo").onclick = () => tab(true);
$("help").onclick = () => $("instructions").showModal();
$("clear").onclick = () => {
    if ($("source").value && !exampleId && !confirm(t("清空当前内容？"))) return;
    selectExample(null);
    $("source").value = "";
    preview();
    $("source").focus();
};
for (const button of exampleButtons) {
    button.onclick = () => {
        if ($("source").value && !exampleId && !confirm(t("用示例替换现有内容？"))) return;
        tab(false);
        selectExample(button.dataset.example);
    };
}
$("copy").onclick = async () => {
    try {
        await navigator.clipboard.writeText($("source").value);
        notify("源码已复制。");
    } catch {
        $("source").select();
        notify("请按 Ctrl / Cmd + C 复制。");
    }
};
$("download").onclick = async () => {
    const doc = preview();
    if (!doc.ok || doc.unresolved.length) return notify(doc.message, true);
    exporting = true;
    refreshRoute();
    $("download").disabled = true;
    notify("正在生成 Word…");
    try {
        const result = web ? web.exportDocument(doc) : await post("/api/word", JSON.stringify({
            records: [{
                blocks: doc.blocks
            }]
        }), true);
        const link = document.createElement("a");
        link.href = URL.createObjectURL(web ? result : await result.blob());
        link.download = "Math2Word.docx";
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 30000);
        notify(i18n.count(doc.formulas, true));
        feedback.exported = doc.formulas;
    } catch (e) {
        notify(e.message, true);
    } finally {
        exporting = false;
        refreshRoute();
        $("download").disabled = false;
    }
};
$("file").onchange = e => select(e.target.files[0]);
document.addEventListener("paste", e => {
    if (e.clipboardData.files.length && !document.querySelector("dialog[open]")) {
        e.preventDefault();
        select(e.clipboardData.files[0]);
    }
});
document.addEventListener("dragover", e => {
    if (e.dataTransfer.types.includes("Files")) e.preventDefault();
});
document.addEventListener("drop", e => {
    if (e.dataTransfer.files.length) {
        e.preventDefault();
        select(e.dataTransfer.files[0]);
    }
});
// Credentials live in this page only. Send just one service per request.
let active = null, last = null, exporting = false, envAvailable = false;
const setting = $("settings");
const provider = () => setting.querySelector("input[name=provider]:checked").value;
const reuse = () => provider() !== "mathpix" && $("same").checked;
for (const prefix of ["vision", "review"]) {
    const fragment = $("visionTemplate").content.cloneNode(true);
    for (const input of fragment.querySelectorAll("input")) {
        input.id = prefix + input.dataset.field;
    }
    $(prefix + "Fields").append(fragment);
    $(prefix + "url").oninput = () => {
        // Keys belong to endpoints. Never silently send one to a changed address.
        $(prefix + "key").value = "";
    };
}
$("appId").oninput = () => { $("appKey").value = ""; };

function showFields() {
    const kind = provider();
    $("mathFields").hidden = kind !== "mathpix";
    $("visionFields").hidden = kind !== "vision";
    $("envInfo").hidden = kind !== "env";
    $("reviewOptions").hidden = !$("enableReview").checked;
    $("sameRow").hidden = kind === "mathpix";
    $("reviewFields").hidden = reuse();
    $("settingsError").textContent = "";
    $("firstResult").textContent = "";
    $("secondResult").textContent = "";
}
setting.oninput = showFields;

function emptyFields() {
    for (const input of setting.querySelectorAll("input:not([type=radio],[type=checkbox])")) input.value = "";
}
function openSettings() {
    emptyFields();
    const kind = active?.first.provider || "mathpix";
    setting.querySelector('input[value="' + kind + '"]').checked = true;
    $("enableReview").checked = !!active?.second;
    $("same").checked = !active?.second || active.first === active.second;
    if (kind === "mathpix" && active) {
        $("appId").value = active.first.appId;
        $("appKey").value = active.first.key;
    }
    for (const [prefix, item] of [["vision", active?.first], ["review", active?.second]]) {
        if (item?.provider !== "vision" || (prefix === "review" && reuse())) continue;
        for (const field of ["url", "model", "key"]) $(prefix + field).value = item[field];
    }
    showFields();
    setting.showModal();
    setting.querySelector(".modalBody").scrollTop = 0;
}
function field(id, optional = false) {
    const input = $(id);
    const value = input.value.trim();
    if ((!optional && !value) || ((input.type === "password" || id === "appId") && /[^\x21-\x7e]/.test(value))) {
        input.focus();
        throw new Error(t("请填写有效的{field}。", {field: input.closest("label").textContent.trim()}));
    }
    return value;
}
function vision(prefix) {
    const url = field(prefix + "url");
    try {
        const target = new URL(url);
        const local = ["127.0.0.1", "localhost", "[::1]"].includes(target.hostname);
        if (!(target.protocol === "https:" || (local && target.protocol === "http:")) ||
            target.username || target.password || /[\s\\?#]/.test(url)) throw new Error();
    } catch {
        $(prefix + "url").focus();
        throw new Error("请填写完整 HTTPS 接口地址，不含账号或参数。本机可用 HTTP。");
    }
    return {provider:"vision", url, model:field(prefix + "model"), key:field(prefix + "key", true)};
}
function primary() {
    if (provider() === "mathpix") return {provider:"mathpix", appId:field("appId"), key:field("appKey")};
    return provider() === "env" ? {provider:"env"} : vision("vision");
}
function describe(service) {
    if (service.provider === "mathpix") return "Mathpix";
    if (service.provider === "env") return t("环境变量中的视觉模型");
    const host = new URL(service.url).host;
    return service.model + (i18n.lang === "zh" ? "（" + host + "）" : " (" + host + ")");
}
let localMode = true;
function switchMode(local) {
    if (busy) return;
    localMode = local;
    progress("");
    refreshRoute();
}
$("localMode").onclick = () => switchMode(true);
$("apiMode").onclick = () => switchMode(false);
function refreshRoute() {
    $("localMode").setAttribute("aria-pressed", String(localMode));
    $("apiMode").setAttribute("aria-pressed", String(!localMode));
    $("localMode").disabled = $("apiMode").disabled = busy;
    $("offlineTools").hidden = !localMode;
    $("onlineTools").hidden = localMode;
    localImage.render(!!file, busy, localMode);
    $("apiSettings").classList.toggle("configured", !!active);
    $("serviceLabel").textContent = t(active ? (active.second ? "识别 + 二次核验" : "单次识别") : "尚未设置识别服务");
    if (!active) {
        $("notice").textContent = t("打开 API 设置，填写 Mathpix 凭据或视觉模型信息。文字转 Word 无需配置。");
    } else {
        const first = describe(active.first);
        $("notice").textContent = active.second
            ? t("图片将发送至 {first}。图片和初稿还将发送至 {second} 核验，共两次请求。可能产生费用。", {first, second:describe(active.second)})
            : t("图片将发送至 {first}。结果将替换示例或追加到正文。可能产生费用。", {first});
    }
    $("recognize").textContent = t(active?.second ? "识别并核验" : "识别并追加到正文");
    if (localMode) $("recognize").textContent = t(localImage.region ? "识别选中公式" : "本地识别");
    $("recognize").hidden = localMode && !localImage.ready;
    $("recognize").disabled = !(localMode ? localImage.ready : active) || !file || busy || exporting;
    $("resume").disabled = exporting;
    $("apiSettings").disabled = $("configure").disabled = busy;
    $("download").disabled = busy || exporting;
    $("file").disabled = busy;
    $("resume").hidden = localMode || !last || busy;
}
$("apiSettings").onclick = $("configure").onclick = openSettings;
$("closeSettings").onclick = $("cancelSettings").onclick = () => setting.close();
setting.onclose = emptyFields;
$("applySettings").onclick = () => {
    try {
        const first = primary();
        const second = $("enableReview").checked ? (reuse() ? first : vision("review")) : null;
        active = {first,second};
        localMode = false;
        setting.close();
        refreshRoute();
        progress("");
        notify("API 设置已在当前页面生效。");
    } catch (e) {
        $("settingsError").textContent = t(e.message);
        $("settingsError").scrollIntoView({block:"nearest"});
    }
};
$("resetSettings").onclick = () => {
    active = null;
    localMode = true;
    emptyFields();
    setting.close();
    refreshRoute();
    progress("");
    notify("已清除本页设置。环境变量请在启动服务的终端中管理。");
};

async function probe(second) {
    const result = $(second ? "secondResult" : "firstResult");
    const controls = setting.querySelectorAll("input,button");
    try {
        const config = second && !reuse() ? vision("review") : primary();
        if (!confirm(t("将向 {service} 发送一张内置算式图，可能产生费用。继续测试吗？", {service: describe(config)}))) return;
        controls.forEach(el => { el.disabled = true; });
        setting.oncancel = e => e.preventDefault();
        result.className = "";
        result.textContent = t("测试中…");
        await post("/api/test", JSON.stringify(config), true);
        result.textContent = t("已收到有效结果");
    } catch (e) {
        result.className = "invalid";
        result.textContent = t(e.message);
    } finally {
        controls.forEach(el => { el.disabled = false; });
        setting.oncancel = null;
    }
}
$("testFirst").onclick = () => probe(false);
$("testSecond").onclick = () => probe(true);

function progress(text, error = false) {
    $("progress").classList.toggle("error", error);
    stage = {text, error};
    $("progress").textContent = t(text);
}
function discardResult() {
    last = null;
    $("draftText").textContent = $("verifiedText").textContent = "";
    $("originalImage").removeAttribute("src");
    $("resume").hidden = true;
    progress("");
}
function appendText(text, stayOnImage = false) {
    const current = $("source").value;
    const next = current && !exampleId ? current + "\n\n" + text : text;
    if (next.length > 30000) {
        const link = document.createElement("a");
        link.href = URL.createObjectURL(new Blob([text], {type:"text/plain"}));
        link.download = "transcription.txt";
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 30000);
        progress("追加后超出长度限制，识别结果已单独下载。", true);
        return;
    }
    selectExample(null);
    $("source").value = next;
    tab(stayOnImage);
    preview();
    $("source").scrollTop = $("source").scrollHeight;
    $("preview").scrollTop = $("preview").scrollHeight;
}
// Mark the smallest single span covering all differences, without rendering HTML.
function markChanges(before, after) {
    let start = 0, end = 0;
    const n = Math.min(before.length, after.length);
    while (start < n && before[start] === after[start]) start++;
    while (end < n - start && before.at(-end-1) === after.at(-end-1)) end++;
    for (const [id, text] of [["draftText", before], ["verifiedText", after]]) {
        const mark = document.createElement("mark");
        mark.textContent = text.slice(start, text.length - end);
        $(id).replaceChildren(text.slice(0, start), mark, text.slice(text.length - end));
    }
}
$("zoom").onclick = () => {
    const zoom = $("zoom");
    zoom.setAttribute("aria-pressed", String(zoom.getAttribute("aria-pressed") !== "true"));
};
function showComparison() {
    const {draft, verified, error} = last;
    const same = draft === verified;
    $("zoom").setAttribute("aria-pressed", "false");
    $("originalImage").src = $("thumb").src;
    $("draftText").textContent = draft;
    $("verifiedText").textContent = verified || "";
    if (verified && !same) markChanges(draft, verified);
    $("versions").classList.toggle("single", same || !verified);
    $("verifiedColumn").hidden = $("useVerified").hidden = same || !verified;
    $("retry").hidden = !!verified || !active?.second;
    $("reviewMessage").textContent = error
        ? t("核验失败。{reason} 初稿已保留。", {reason:t(error)})
        : t(same ? "两次结果一致，请对照原图检查。" : "两次结果不同，请对照原图选择要写入正文的版本。");
    $("reviewMessage").classList.toggle("invalid", !!error);
    $("useDraft").textContent = t(same ? "采用结果" : "采用初稿");
    $("compare").showModal();
}
$("closeCompare").onclick = () => $("compare").close();
$("resume").onclick = showComparison;
for (const [id, key] of [["useDraft","draft"], ["useVerified","verified"]]) {
    $(id).onclick = () => {
        const text = last[key];
        $("compare").close();
        discardResult();
        appendText(text);
    };
}

async function requestText(service, draft) {
    if (web) return web.recognize(file,service.region);
    const body = new FormData();
    body.append("image", file, "input");
    body.append("config", JSON.stringify(service));
    if (draft) body.append("draft", draft);
    const response = await post(draft ? "/api/review" : "/api/ocr", body);
    return (await response.json()).text;
}
async function runRecognition(retry) {
    if (!file || busy || exporting || (localMode ? !localImage.ready : !active)) return;
    if (localMode && retry) return;
    if (!localMode && localImage.region && !confirm(t("框选仅用于本地识别。API 将收到整张原图，继续吗？"))) return;
    if (retry && (!active.second || !last)) return;
    if (!retry && last && !confirm(t("重新识别会替换上次核验结果，并可能再次计费。继续吗？"))) return;
    if (!retry) discardResult();
    busy = true;
    refreshRoute();
    notify("");
    try {
        if (localMode) {
            progress("正在本机识别公式…");
            const text = await requestText({provider:"local",region:localImage.region});
            appendText(text, true);
            if ($("source").value.endsWith(text)) {
                progress("已插入初稿。请对照原图核对，可在「文字与公式」中修改。");
                if (matchMedia("(max-width:800px)").matches) $("preview").scrollIntoView({block:"nearest"});
            }
            return;
        }
        if (!retry) {
            progress(active.second ? "1 / 2　正在识别图片…" : "正在识别图片…");
            const draft = await requestText(active.first);
            if (!active.second) {
                progress("");
                appendText(draft);
                return;
            }
            last = {draft};
        }
        progress("2 / 2　正在对照原图核验初稿…");
        try {
            last.verified = await requestText(active.second, last.draft);
            last.error = "";
        } catch (e) {
            last.error = e.message;
        }
        progress("核验结果待选择。");
        showComparison();
    } catch (e) {
        progress(e.message, true);
    } finally {
        busy = false;
        refreshRoute();
    }
}
$("recognize").onclick = () => runRecognition(false);
$("retry").onclick = () => {
    if (!confirm(t("将向 {service} 重发原图和初稿，可能产生费用。继续吗？", {service: describe(active.second)}))) return;
    $("compare").close();
    runRecognition(true);
};
// Bind after creating both sets of vision fields, before previewing any content.
const switchLanguage = i18n.bind(document);
$("language").onclick = () => {
    const previous = feedback;
    const scroll = $("preview").scrollTop;
    switchLanguage();
    if (exampleId) $("source").value = examples[exampleId][i18n.lang];
    preview();
    $("preview").scrollTop = scroll;
    refreshRoute();
    if (stage) progress(stage.text, stage.error);
    if (previous?.text) {
        feedback = previous;
        $("feedback").textContent = previous.exported === undefined
            ? t(previous.text) : i18n.count(previous.exported, true);
        $("feedback").classList.toggle("error", previous.error);
    }
};
localImage.init();
selectExample("debt");
refreshRoute();
if (!web) fetch("/api/status").then(r => r.json()).then(config => {
    envAvailable = !!config.ocr;
    $("envChoice").hidden = !envAvailable;
    if (!active && envAvailable && !setting.open) active = {first:{provider:"env"}, second:null};
    refreshRoute();
}).catch(() => notify("未连接到本地服务。", true));

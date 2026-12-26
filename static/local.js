// Copyright (c) 2026 Math2Word contributors
// SPDX-License-Identifier: AGPL-3.0-only
// Separate commercial terms available. See LICENSE and COMMERCIAL.md.

"use strict";

// Keep model download and recognition separate. A missing model never triggers a remote OCR call.
const localImage = (() => {
    let state = null, loading = false, region = null, start = null, pending = null;
    let thumbnail = null;
    const byId = id => document.getElementById(id);
    const translate = i18n.t;

    function render(hasImage, busy, local) {
        const ready = state?.ready;
        const downloading = loading || state?.installing;
        const status = !state ? "正在检查模型…" : !state.runtime ? (window.browserTools ? "图片识别不可用" : "请更新 requirements.txt 中的依赖") :
            ready ? "已就绪 · 离线" : downloading ? "正在下载…" : "需要首次下载";
        byId("localState").textContent = translate(status) + (downloading ? " " + (state?.percent || 0) + "%" : "");
        byId("installModel").hidden = !state?.runtime || ready || downloading;
        byId("modelProgress").hidden = !downloading;
        byId("modelProgress").value = state?.percent || 0;
        byId("cropImage").hidden = !hasImage;
        byId("cropImage").disabled = byId("tryImage").disabled = busy;
        byId("fullImage").hidden = !region;
        byId("fullImage").disabled = busy;
        const thumb = byId("thumb");
        if (hasImage && thumbnail) {
            const url = local ? thumbnail : originalURL;
            if (thumb.src !== url) thumb.src = url;
        }
    }

    async function check() {
        if (window.browserTools) {
            const result = await window.browserTools.status();
            state = {runtime:true, ready:result.ready};
            refreshRoute();
            return;
        }
        const r = await fetch("/api/local");
        if (!r.ok) throw new Error("无法读取本地模型状态，请重启本地服务。");
        state = await r.json();
        refreshRoute();
    }

    async function install() {
        const question = window.browserTools ? "下载约 131 MB 识别模型和运行组件到浏览器？图片不会上传。" : "从 Hugging Face 下载约 120 MB 模型到本机？此操作不会上传图片。";
        if (loading || !confirm(translate(question))) return;
        loading = true;
        progress("");
        refreshRoute();
        try {
            if (window.browserTools) {
                await window.browserTools.install(percent => {
                    state.percent = percent;
                    refreshRoute();
                });
            } else {
                await post("/api/local/install", "{}", true);
            }
        } catch (e) {
            progress(e.message, true);
        } finally {
            loading = false;
            await check().catch(() => progress("无法读取本地模型状态，请重启本地服务。", true));
        }
    }

    let originalURL = null;
    function reset() {
        const thumb = byId("thumb");
        if (originalURL) thumb.src = originalURL;
        region = thumbnail = originalURL = null;
        byId("cropPicture").removeAttribute("src");
    }

    function point(e) {
        const box = byId("cropStage").getBoundingClientRect();
        const clamp = n => Math.max(0, Math.min(1, n));
        return [clamp((e.clientX-box.left)/box.width),clamp((e.clientY-box.top)/box.height)];
    }

    function paint(box) {
        const overlay = byId("selection");
        overlay.hidden = !box;
        byId("applyCrop").disabled = !box;
        if (!box) return;
        const [l,t,r,b] = box;
        Object.assign(overlay.style, {left:l*100+"%",top:t*100+"%",width:(r-l)*100+"%",height:(b-t)*100+"%"});
    }

    function init() {
        const stage = byId("cropStage");
        const picture = byId("cropPicture");
        byId("tryImage").onclick = async () => {
            try {
                const r = await fetch(window.browserTools ? "./static/formula-example.png" : "/static/formula-example.png");
                if (!r.ok) throw new Error();
                select(await r.blob());
            } catch { progress("无法载入示例图片。",true); }
        };
        byId("cropImage").onclick = () => {
            originalURL ||= byId("thumb").src;
            picture.src = originalURL;
            start = null;
            pending = region;
            paint(pending);
            byId("cropDialog").showModal();
        };
        stage.onpointerdown = e => {
            if (!e.isPrimary || e.button !== 0) return;
            stage.setPointerCapture(e.pointerId);
            start = point(e);
            pending = null;
            paint(null);
        };
        stage.onpointermove = e => {
            if (!start || !e.isPrimary) return;
            const [x,y] = point(e);
            pending = [Math.min(x,start[0]),Math.min(y,start[1]),Math.max(x,start[0]),Math.max(y,start[1])];
            if (Math.abs(x-start[0])*picture.naturalWidth < 6 || Math.abs(y-start[1])*picture.naturalHeight < 6) pending = null;
            paint(pending);
        };
        stage.onpointerup = e => {stage.onpointermove(e); start = null;};
        stage.onpointercancel = () => {start = null; pending = region; paint(pending);};
        byId("cancelCrop").onclick = () => byId("cropDialog").close();
        byId("fullImage").onclick = () => {reset();progress("");refreshRoute();};
        byId("applyCrop").onclick = () => {
            if (!pending) return;
            const [l,t,r,b] = pending;
            const w = (r-l)*picture.naturalWidth, h = (b-t)*picture.naturalHeight;
            const scale = Math.min(1,1000/w,500/h);
            const canvas = document.createElement("canvas");
            canvas.width = Math.max(1,Math.round(w*scale));
            canvas.height = Math.max(1,Math.round(h*scale));
            canvas.getContext("2d").drawImage(picture,l*picture.naturalWidth,t*picture.naturalHeight,w,h,0,0,canvas.width,canvas.height);
            thumbnail = canvas.toDataURL("image/png");
            region = pending;
            byId("cropDialog").close();
            progress("");
            refreshRoute();
        };
        async function poll() {
            try { await check(); }
            catch {
                if (window.browserTools) {
                    state = {runtime:false, ready:false};
                    refreshRoute();
                    progress("当前浏览器不支持图片识别，文字转 Word 仍可使用。", true);
                } else progress("无法读取本地模型状态，请重启本地服务。", true);
            }
            if (state?.installing || loading) setTimeout(poll, 650);
        }
        byId("installModel").onclick = () => {
            const task = install();
            if (loading && !window.browserTools) setTimeout(poll, 500);
            return task;
        };
        poll();
    }
    return {init,render,reset,get region(){return region;},get ready(){return !!state?.ready;}};
})();

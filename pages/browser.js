// Copyright (c) 2026 Math2Word contributors
// SPDX-License-Identifier: AGPL-3.0-only
// Separate commercial terms available. See LICENSE and COMMERCIAL.md.

"use strict";

// The GitHub Pages build has no server API. Use the same editor and preview as localhost.
window.browserTools = (() => {
    let worker;
    const messages={
        blank:"未找到清晰公式，请框选一条公式后重试。",
        incomplete:"未得到完整公式，请缩小选区或换一张更清晰的图片。",
        large:"请选择 2000 万像素以内的静态图片。",
        missing:"模型缓存不可用，请刷新后重新下载。"
    };
    function run(action, payload={}, report=()=>{}) {
        return new Promise((resolve,reject)=>{
            const error=code=>reject(new Error(messages[code] || (action==="install"?
                "模型下载失败，请检查网络和浏览器存储空间后重试。":"浏览器识别失败，请换用新版 Chrome 或缩小选区。")));
            worker ||= new Worker("./ocr-worker.js?v=2",{type:"module"});
            worker.onerror = () => {
                worker.terminate();
                worker=null;
                error("failed");
            };
            worker.onmessage=({data})=>{
                if(data.percent!==undefined) report(data.percent);
                else if(data.error) error(data.error);
                else resolve(data);
            };
            worker.postMessage({action,...payload});
        });
    }
    return {
        status:()=>run("status"),
        install:report=>run("install",{},report),
        recognize:async(file,region)=>(await run("recognize",{file,region})).text,
        exportDocument:browserWord.exportDocument
    };
})();

// Copyright (c) 2026 Math2Word contributors
// SPDX-License-Identifier: AGPL-3.0-only
// Separate commercial terms available. See LICENSE and COMMERCIAL.md.

const {chromium} = require("playwright");
const assert = require("node:assert/strict");
const {execFileSync} = require("node:child_process");
const root = process.argv[2] || "http://127.0.0.1:8765/";

async function check() {
    const browser = await chromium.launch({channel:"chrome",headless:true});
    try {
        const page = await browser.newPage({locale:"zh-CN",viewport:{width:1320,height:860}});
        const calls=[],errors=[];
        page.setDefaultTimeout(20000);
        page.on("pageerror",error=>errors.push(error.message));
        page.on("request",r=>{
            if (r.url().startsWith("http")) calls.push([r.method(),r.url()]);
        });
        page.on("dialog",d=>d.accept());
        await page.goto(root,{timeout:120000});
        assert.equal(await page.locator("html").getAttribute("lang"),"en");
        assert(await page.locator("#apiSettings").isHidden());

        async function save(sample) {
            const count=await page.locator("#preview math").count();
            assert(count>0);
            const [download]=await Promise.all([page.waitForEvent("download"),page.click("#download")]);
            execFileSync("python3",["-c",String.raw`import sys, zipfile, xml.etree.ElementTree as E
with zipfile.ZipFile(sys.argv[1]) as doc:
    assert doc.testzip() is None
    root=E.fromstring(doc.read("word/document.xml"))
    find=lambda tag:root.findall(".//{http://schemas.openxmlformats.org/officeDocument/2006/math}"+tag)
    assert len(find("oMath"))==int(sys.argv[2])
    assert not root.findall(".//{*}drawing")
    if sys.argv[3]=="debt": assert len(find("groupChr"))==4
    if sys.argv[3]=="constrained": assert len(find("m"))==3
    if sys.argv[3]=="ocr": assert find("f") and find("rad")
    for op in find("nary"): assert "".join(op.find("{*}e").itertext()).strip()
`,await download.path(),String(count),sample]);
        }
        for (const lang of ["en","zh"]) {
            for (const id of ["debt","preferences","constrained","basic"]) {
                await page.click("[data-example="+id+"]");
                await save(id);
            }
            await page.click("#language");
        }
        assert(!calls.some(([,url])=>url.includes("/model/")));
        await page.click("#photo");
        for (const [label, guide] of [["Download local edition (ZIP)", "README.md"], ["下载本地版（ZIP）", "README.zh-CN.md"]]) {
            const note = page.locator("#upload .localEdition");
            assert(await note.isVisible());
            assert.match(await note.innerText(), /API key/i);
            const download = note.locator(".localDownload");
            assert.equal((await download.innerText()).trim(), label);
            assert.equal(await download.getAttribute("href"), "https://github.com/dhtm6188-dot/Math2Word/archive/refs/heads/main.zip");
            assert((await note.locator(".localLinks a:not(.localDownload):visible").getAttribute("href")).includes(guide));
            await page.click("#help");
            assert.equal((await page.locator("#instructions .localDownload").innerText()).trim(), label);
            await page.keyboard.press("Escape");
            await page.click("#language");
        }
        await page.click("#tryImage");
        await page.click("#installModel");
        await page.waitForFunction(()=>!document.querySelector("#recognize").hidden ||
            document.querySelector("#progress").classList.contains("error"),null,{timeout:240000});
        assert(await page.locator("#recognize").isVisible(),await page.locator("#progress").textContent());
        await page.context().setOffline(true);
        await page.click("#recognize");
        await page.waitForFunction(()=>!document.querySelector("#recognize").disabled,null,{timeout:120000});
        assert.match(await page.inputValue("#source"),/sqrt/);
        await save("ocr");
        await page.click("#edit");
        await page.fill("#source",String.raw`Test & 中文 $a^2+b^2=c^2$ and $\int_0^1 x^2\,dx=\frac{1}{3}$.`);
        await page.waitForFunction(()=>document.querySelectorAll("#preview math").length===2);
        await save("custom");
        await page.setViewportSize({width:360,height:780});
        assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
        assert.deepEqual(errors,[]);
        assert(calls.every(([method,url])=>method==="GET" && url.startsWith(root) && !url.includes("/api/")));
        console.log("Browser examples, custom input, offline OCR, DOCX structure and request checks passed");
    } finally { await browser.close(); }
}
check().catch(e=>{console.error(e);process.exitCode=1;});

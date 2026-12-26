// Copyright (c) 2026 Math2Word contributors
// SPDX-License-Identifier: AGPL-3.0-only
// Separate commercial terms available. See LICENSE and COMMERCIAL.md.

"use strict";

// Keep image data in this worker. Only static runtime and model assets are fetched.
const modelFiles = Object.keys(self.modelManifest);
const cacheName = "math2word-ocr-parts-" + self.modelManifest["encoder_model.onnx"].sha256.slice(0,12);
let cache, sessions, memory;
const url = name => new URL("model/"+name+".bin",self.location.href).href;

async function cached() {
    if (sessions || memory) return true;
    try {
        cache ||= await caches.open(cacheName);
        const keys = new Set((await cache.keys()).map(k=>k.url));
        return modelFiles.every(name=>self.modelManifest[name].parts.every(key=>keys.has(url(key))));
    } catch { return false; }
}

async function sha256(data) {
    const hash=await crypto.subtle.digest("SHA-256",data);
    return Array.from(new Uint8Array(hash),x=>x.toString(16).padStart(2,"0")).join("");
}

async function part(key,install) {
    const path=url(key);
    if (cache) {
        const hit=await cache.match(path);
        if (hit) {
            const data=await hit.arrayBuffer();
            if (await sha256(data)===key) return data;
            await cache.delete(path);
        }
    }
    if (!install) throw Error("missing");
    for (let attempt=0; attempt<3; attempt++) {
        const abort=new AbortController();
        const timer=setTimeout(()=>abort.abort(),45000);
        try {
            const response=await fetch(path,{credentials:"omit",redirect:"error",
                signal:abort.signal,cache:attempt?"reload":"default"});
            if (!response.ok) throw Error("download");
            const data=await response.arrayBuffer();
            if (await sha256(data)!==key) throw Error("download");
            if (cache) {
                try { await cache.put(path,new Response(data)); } catch { cache=null; }
            }
            return data;
        } catch {
            if (attempt===2) throw Error("download");
            await new Promise(resolve=>setTimeout(resolve,700*(attempt+1)));
        } finally { clearTimeout(timer); }
    }
}

async function readModel(install) {
    if (memory) return memory;
    const data = {};
    const total = Object.values(self.modelManifest).reduce((n,x)=>n+x.size,0);
    let downloaded = 0;
    for (const name of modelFiles) {
        const spec=self.modelManifest[name], array=new Uint8Array(spec.size);
        let offset=0;
        for(let i=0;i<spec.parts.length;i+=4) {
            const chunks=await Promise.all(spec.parts.slice(i,i+4).map(key=>part(key,install)));
            for (const chunk of chunks) {
                array.set(new Uint8Array(chunk),offset);
                offset+=chunk.byteLength;
                downloaded+=chunk.byteLength;
            }
            if (install) self.postMessage({percent: Math.min(99,Math.floor(100*downloaded/total))});
        }
        if (offset!==spec.size || await sha256(array)!==spec.sha256) throw Error("missing");
        data[name]=array;
    }
    memory=data;
    return data;
}

async function load() {
    if (sessions) return sessions;
    const data=await readModel(false);
    const ort=await import("./ort.wasm.bundle.min.mjs");
    ort.env.wasm.numThreads=1;
    ort.env.wasm.proxy=false;
    ort.env.wasm.wasmBinary=data["ort-wasm-simd-threaded.wasm"].buffer;
    const create = name => ort.InferenceSession.create(data[name],{executionProviders:["wasm"]});
    const encoder=await create("encoder_model.onnx");
    const decoder=await create("decoder_model.onnx");
    const vocab=JSON.parse(new TextDecoder().decode(data["tokenizer.json"])).model.vocab;
    const tokens=[];
    for (const [piece,id] of Object.entries(vocab)) tokens[id]=piece;
    sessions={ort,encoder,decoder,tokens};
    memory=null;
    return sessions;
}

function decode(pieces) {
    const alphabet = new Map();
    let code=256;
    for (let i=0;i<256;i++) {
        const visible=i>=33&&i<=126||i>=161&&i<=172||i>=174;
        alphabet.set(visible?i:code++,i);
    }
    const bytes=Uint8Array.from(pieces.join(""),ch=>alphabet.get(ch.charCodeAt(0)));
    return new TextDecoder("utf-8",{fatal:true}).decode(bytes)
        .replace(/[_^]\s*\{\s*\}/g,"")
        .replace(/\\begin\{array\}\s*\{([lcr|\s]+)\}/g,(_,spec)=>"\\begin{array}{"+spec.replace(/\s/g,"")+"}")
        .replace(/\\operatorname(\*?)\s*\{([A-Za-z ]+)\}/g,(_,star,s)=>"\\operatorname"+star+"{"+s.replaceAll(" ","")+"}")
        .replace(/ *([_^]) */g,"$1").replace(/\{ +/g,"{").replace(/ +\}/g,"}").replace(/(\\[A-Za-z]+) +(?=\{)/g,"$1").trim();
}

async function pixels(file,region) {
    const bitmap=await createImageBitmap(file);
    const {width:w,height:h}=bitmap;
    if (w*h>20000000) { bitmap.close(); throw Error("large"); }
    const [x,y,r,b]=region||[0,0,1,1];
    const sw=(r-x)*w,sh=(b-y)*h,scale=Math.min(1,3000/Math.max(sw,sh));
    const width=Math.round(sw*scale),height=Math.round(sh*scale);
    if (width<5 || height<5) { bitmap.close(); throw Error("blank"); }
    const src=new OffscreenCanvas(width,height), ctx=src.getContext("2d",{willReadFrequently:true});
    ctx.fillStyle="white";
    ctx.fillRect(0,0,width,height);
    ctx.drawImage(bitmap,x*w,y*h,sw,sh,0,0,width,height);
    bitmap.close();
    const img=ctx.getImageData(0,0,width,height), a=img.data;
    let min=255,max=0,sum=0;
    for(let i=0;i<a.length;i+=4){
        const v=Math.round(.299*a[i]+.587*a[i+1]+.114*a[i+2]);
        a[i]=v;
        min=Math.min(min,v);
        max=Math.max(max,v);
        sum+=v;
    }
    if (max-min<24) throw Error("blank");
    const dark=sum<128*width*height;
    let left=width,top=height,right=0,bottom=0;
    for(let i=0;i<a.length;i+=4){
        const v=(dark?max-a[i]:a[i]-min)*255/(max-min);
        a[i]=a[i+1]=a[i+2]=v;
        if(v<185){
            const col=(i/4)%width,row=Math.floor(i/4/width);
            left=Math.min(left,col); right=Math.max(right,col+1);
            top=Math.min(top,row); bottom=Math.max(bottom,row+1);
        }
    }
    if(right-left<5 || bottom-top<5) throw Error("blank");
    ctx.putImageData(img,0,0);
    const out=new OffscreenCanvas(384,384).getContext("2d",{willReadFrequently:true});
    out.fillStyle="white";
    out.fillRect(0,0,384,384);
    out.imageSmoothingQuality="high";
    out.drawImage(src,left-4,top-4,right-left+8,bottom-top+8,0,0,384,384);
    const rgba=out.getImageData(0,0,384,384).data;
    const n=384*384, tensor=new Float32Array(n*3);
    for(let i=0;i<n;i++)tensor[i]=tensor[i+n]=tensor[i+2*n]=rgba[4*i]/127.5-1;
    return tensor;
}

async function recognize(file,region) {
    const input=await pixels(file,region);
    const {ort,encoder,decoder,tokens}=await load();
    const tensor=new ort.Tensor("float32",input,[1,3,384,384]);
    let features;
    try {
        features=(await encoder.run({pixel_values:tensor})).last_hidden_state;
        const ids=[1n],pieces=[],deadline=performance.now()+90000;
        while (ids.length<=512 && performance.now()<deadline) {
            const seq=new ort.Tensor("int64",BigInt64Array.from(ids),[1,ids.length]);
            let logits,token=0;
            try{
                logits=(await decoder.run({input_ids:seq,encoder_hidden_states:features})).logits;
                const scores=logits.data.subarray(-tokens.length);
                for(let i=1;i<scores.length;i++) if(scores[i]>scores[token]) token=i;
            }finally{seq.dispose();logits?.dispose();}
            if(token===2) {
                const text=decode(pieces);
                if(text && text.length<=12000) return "\\[\n"+text+"\n\\]";
                break;
            }
            if(token<5)break;
            ids.push(BigInt(token));
            pieces.push(tokens[token]);
        }
        throw Error("incomplete");
    }finally{tensor.dispose();features?.dispose();}
}

self.onmessage = async ({data}) => {
    try{
        if(data.action==="status") self.postMessage({ready:await cached()});
        if(data.action==="install"){
            await readModel(true);
            await load();
            self.postMessage({ready:true});
        }
        if(data.action==="recognize") self.postMessage({text:await recognize(data.file,data.region)});
    }catch(e){
        self.postMessage({error:["blank","large","incomplete","missing"].includes(e.message)?e.message:"failed"});
    }
};

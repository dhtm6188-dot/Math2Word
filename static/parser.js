// Copyright (c) 2026 Math2Word contributors
// SPDX-License-Identifier: AGPL-3.0-only
// Separate commercial terms available. See LICENSE and COMMERCIAL.md.

const forbidden = /\\(?:(?:immediate\s*)?write|openout|closeout|read|input|include|includeonly|usepackage|documentclass|begin\s*\{document\}|end\s*\{document\}|catcode|csname|endcsname|newcommand|renewcommand|providecommand|def|edef|gdef|xdef|special|includegraphics|href|url|htmlClass|htmlId|htmlStyle|htmlData|pdfliteral|pdfobj|pdfxform|pdfrefxform|directlua|write18|shellescape)\b/i;

function stripLatex(value) {
    let text = String(value || '').trim();
    for (const [left, right] of [
            ['\\[', '\\]'],
            ['$$', '$$'],
            ['\\(', '\\)']
        ])
        if (text.startsWith(left) && text.endsWith(right)) {
            text = text.slice(left.length, -right.length).trim();
            break
        } return text
}

function validateLatex(value, explicitMath = false) {
    const latex = stripLatex(value);
    if (!latex) return {
        ok: false,
        latex: '',
        message: '请先粘贴 LaTeX 源码。'
    };
    if (latex.length > 12000) return {
        ok: false,
        latex,
        message: '源码过长，请拆成多条公式。'
    };
    if (hasMathSpanDelimiter(latex) || /\$\$/.test(latex)) return {
        ok: false,
        latex,
        message: '检测到多段公式，将按整体内容分别整理。'
    };
    if (!explicitMath && /[\u3400-\u9fff]/.test(latex)) return {
        ok: false,
        latex,
        message: '请只粘贴 LaTeX 源码，不要混入正文说明。'
    };
    if (forbidden.test(latex)) return {
        ok: false,
        latex,
        message: '源码包含不支持的命令。'
    };
    let depth = 0;
    for (let i = 0; i < latex.length; i++) {
        const c = latex[i];
        if (c === '\\') {
            if (i === latex.length - 1) return {
                ok: false,
                latex,
                message: '末尾命令不完整。'
            };
            i++;
            continue
        }
        if (c === '{') depth++;
        else if (c === '}' && --depth < 0) return {
            ok: false,
            latex,
            message: '公式分组不完整。'
        }
    }
    if (depth) return {
        ok: false,
        latex,
        message: '公式分组不完整。'
    };
    return {
        ok: true,
        latex,
        message: '预览正常，可以保存。'
    }
}

function cleanSource(value) {
    const source = String(value || '').replace(/\r\n?/g, '\n').replace(/\x60\x60\x60(?:latex|tex|math|markdown)?[ \t]*\n?/gi, '').replace(/\x60\x60\x60/g, '').replace(/^[ \t]*\n+/, '').trimEnd();
    return source.trim() ? source : ''
}
// A TeX row gap such as \\[6pt] is a row break, never a display delimiter.
function isLatexRowSpacing(value, index) {
    const text = String(value || '');
    let end = index;
    while (text[end] === '\\') end++;
    const count = end - index;
    if (count < 2 || count % 2 || text[end] !== '[') return false;
    return /^\[\s*(?:[+-]?(?:\d+(?:\.\d*)?|\.\d+)\s*(?:pt|pc|in|bp|cm|mm|dd|cc|sp|em|ex|mu|\\(?:jot|baselineskip|lineskip|arraystretch))|[+-]?\\(?:jot|baselineskip|lineskip))\s*\]/.test(text.slice(end, end + 160));
}

function hasMathSpanDelimiter(value) {
    const text = String(value || ''),
        pattern = /\\+[()[\]]/g;
    let match;
    while ((match = pattern.exec(text)))
        if (!isLatexRowSpacing(text, match.index)) return true;
    return false;
}

function normalizeEscapedMathSpans(value) {
    const text = String(value || '');
    let out = '',
        at = 0,
        index = 0;
    while (index < text.length) {
        if (text[index] !== '\\') {
            index++;
            continue
        }
        let openEnd = index;
        while (text[openEnd] === '\\') openEnd++;
        const open = text[openEnd];
        if ((open !== '[' && open !== '(') || isLatexRowSpacing(text, index)) {
            index = openEnd + 1;
            continue
        }
        const close = open === '[' ? ']' : ')',
            openCount = openEnd - index;
        let cursor = openEnd + 1,
            found = null;
        while (cursor < text.length) {
            if (text[cursor] !== '\\') {
                cursor++;
                continue
            }
            let closeEnd = cursor;
            while (text[closeEnd] === '\\') closeEnd++;
            if (text[closeEnd] === close) {
                found = {
                    start: cursor,
                    end: closeEnd + 1,
                    count: closeEnd - cursor
                };
                break
            }
            cursor = closeEnd;
        }
        if (!found) break;
        const body = text.slice(openEnd + 1, found.start),
            escaped = openCount > 1 || found.count > 1;
        // Decode an encoded body only when its commands carry the same escape layer.
        // Doubled outer delimiters alone must not halve genuine TeX row breaks.
        const encodedBody = /(^|[^\\])\\{2,}[A-Za-z]/.test(body);
        out += text.slice(at, index) + '\\' + open + (escaped && encodedBody ? decodeBackslashLayer(body) : body) + '\\' + close;
        at = found.end;
        index = found.end;
    }
    return out + text.slice(at);
}

function normalizeModelMathEscapes(value) {
    return String(value || '').replace(/(?:\\){2,}([()[\]])/g, (token, delimiter, index, text) => isLatexRowSpacing(text, index) ? token : '\\' + delimiter);
}

function normalizeNestedMathSpans(value) {
    const text = String(value || ''),
        stack = [],
        remove = new Set(),
        pattern = /\\+([()[\]])/g;
    let match;
    while ((match = pattern.exec(text))) {
        if (isLatexRowSpacing(text, match.index)) continue;
        const mark = match[1];
        if (mark === '(' || mark === '[') {
            if (stack.length) remove.add(match.index);
            stack.push(mark)
        } else {
            const wanted = mark === ')' ? '(' : '[';
            if (stack.pop() !== wanted) return text;
            if (stack.length) remove.add(match.index)
        }
    }
    if (stack.length || !remove.size) return text;
    return text.replace(/\\+[()[\]]/g, (token, index) => remove.has(index) ? '' : token);
}

function decodeBackslashLayer(value) {
    return String(value || '').replace(/\\{2,}/g, run => run.length % 2 === 0 ? '\\'.repeat(run.length / 2) : run)
}



function normalizeMathTokenEscapes(value) {
    const commands = 'begin|end|frac|dfrac|tfrac|sum|prod|int|oint|sqrt|lim|partial|infty|cdot|times|leq|le|geq|ge|neq|approx|equiv|alpha|beta|gamma|delta|epsilon|varepsilon|theta|lambda|mu|pi|rho|sigma|tau|phi|varphi|psi|omega|hat|widehat|bar|tilde|widetilde|dot|ddot|vec|overline|underline|mathbf|mathrm|mathit|mathcal|mathbb|mathsf|mathtt|operatorname|text|left|right|tag|label|exp|ln|log|sin|cos|tan|max|min|substack';
    return String(value || '').replace(new RegExp('\\\\{2,}(?=(?:' + commands + ')\\b)', 'gi'), run => run.length % 2 === 0 ? '\\'.repeat(run.length / 2) : run)
}

function equationLabelSafe(value) {
    const match = String(value || '').match(/(?:公式|模型|方程)?\s*[（(]?\s*([0-9]{1,3}(?:\.[0-9]{1,3}){0,3}[A-Za-z]?)\s*[)）]?/i);
    return match ? match[1] : ''
}

function formulaWordParts(value, fallbackLabel = '') {
    let latex = stripLatex(normalizeMathTokenEscapes(value)),
        label = equationLabelSafe(fallbackLabel);
    latex = latex.replace(/\\tag\*?\s*\{\s*([0-9]{1,3}(?:\.[0-9]{1,3}){0,3}[A-Za-z]?)\s*\}/gi, (_m, found) => {
        if (!label) label = equationLabelSafe(found);
        return ''
    });
    latex = latex.replace(/\\label\s*\{\s*(?:eq(?:uation)?[:._-]?)?([0-9]{1,3}(?:\.[0-9]{1,3}){0,3}[A-Za-z]?)\s*\}/gi, (_m, found) => {
        if (!label) label = equationLabelSafe(found);
        return ''
    });
    return {
        latex: latex.replace(/\s{2,}/g, ' ').trim(),
        label
    }
}

function mathNeedsContinuation(tex) {
    const value = String(tex || ''),
        left = (value.match(/\\left\b/g) || []).length,
        right = (value.match(/\\right\b/g) || []).length;
    let braces = 0;
    for (let i = 0; i < value.length; i++) {
        if (value[i] === '{' && value[i - 1] !== '\\') braces++;
        if (value[i] === '}' && value[i - 1] !== '\\') braces--
    }
    return left > right || braces > 0 || /[=+\-*/,(]\s*$/.test(value)
}

function sourceTokens(value) {
    let text = normalizeModelMathEscapes(normalizeEscapedMathSpans(cleanSource(value)));
    if (!text) return [];
    const pure = validateLatex(normalizeMathTokenEscapes(text));
    if (pure.ok && !text.includes('$') && !hasMathSpanDelimiter(text) &&
        (/\\[a-zA-Z]+/.test(text) || (/[=^_<>+*/-]/.test(text) && !/[A-Za-z]{3,}\s+[A-Za-z]{2,}/.test(text)))) return [{
        type: 'display',
        value: pure.latex
    }];
    text = text.replace(/\$\$([\s\S]*?)\$\$/g, (_m, math) => '\\[' + math.trim() + '\\]');
    text = text.replace(/(^|[^\\$])\$([^$\n]+?)\$/g, (_m, prefix, math) => prefix + '\\(' + math.trim() + '\\)');
    // Only wrap bare environments: existing math spans must remain intact.
    text = text.replace(/\\\[[\s\S]*?\\\]|\\\([\s\S]*?\\\)|\\begin\{(equation\*?|align\*?|gather\*?|multline\*?)\}[\s\S]*?\\end\{\1\}/g, (whole, env) => env ? '\\[' + whole + '\\]' : whole);
    for (let i = 0; i < 3; i++) text = text.replace(/\\\[\s*\\\[/g, '\\[').replace(/\\\]\s*\\\]/g, '\\]');
    text = normalizeNestedMathSpans(text);
    const pattern = /\\\[([\s\S]*?)\\\]|\\\(([\s\S]*?)\\\)/g,
        tokens = [];
    let at = 0,
        match;
    while ((match = pattern.exec(text))) {
        if (match.index > at) tokens.push({
            type: 'text',
            value: text.slice(at, match.index)
        });
        tokens.push({
            type: match[1] !== undefined ? 'display' : 'inline',
            value: normalizeMathTokenEscapes((match[1] !== undefined ? match[1] : match[2]).trim())
        });
        at = pattern.lastIndex
    }
    if (at < text.length) tokens.push({
        type: 'text',
        value: text.slice(at)
    });
    const out = [];
    for (let i = 0; i < tokens.length; i++) {
        const token = tokens[i];
        if (token.type !== 'display') {
            out.push(token);
            continue
        }
        let tex = token.value,
            j = i;
        while (j + 2 < tokens.length && tokens[j + 1].type === 'text' && tokens[j + 2].type === 'display') {
            const glue = tokens[j + 1].value,
                compact = glue.replace(/\s/g, ''),
                join = !!compact && /^[=+\-*/,:;()]+$/.test(compact) || !compact && mathNeedsContinuation(tex);
            if (!join) break;
            tex += ' ' + compact + ' ' + tokens[j + 2].value;
            j += 2
        }
        out.push({
            type: 'display',
            value: tex.trim()
        });
        i = j
    }
    return out
}

function paragraphIndent(value) {
    const source = String(value || '').replace(/^\n+/, ''),
        match = source.match(/^(?:[ \t]{2,}|\u3000+|\\(?:qquad|quad)(?:\{\})?(?:\s+|$))/);
    return {
        text: (match ? source.slice(match[0].length) : source).trim(),
        firstLineIndent: Boolean(match)
    }
}

function flushRuns(blocks, runs) {
    if (!runs.length) return;
    const hasMath = runs.some(run => run.type === 'inline_formula'),
        text = runs.filter(run => run.type === 'text').map(run => run.text).join('');
    if (hasMath) {
        const first = runs[0]?.type === 'text' ? runs[0] : null,
            indent = paragraphIndent(first?.text || '');
        if (first) first.text = indent.text + (/\S/.test(first.text) ? (first.text.match(/[ \t]+$/)?.[0] || '') : '');
        blocks.push({
            type: 'rich_prose',
            runs: runs.splice(0),
            first_line_indent: indent.firstLineIndent
        })
    } else {
        runs.length = 0;
        for (const raw of text.split(/\n\s*\n/)) {
            const part = paragraphIndent(raw);
            if (part.text) blocks.push({
                type: 'prose',
                text: part.text,
                first_line_indent: part.firstLineIndent
            })
        }
    }
}

function appendTextRuns(blocks, runs, value) {
    const boundary = /\n\s*\n|\n(?=(?:[ \t]{2,}|\u3000+|\\(?:qquad|quad)(?:\{\})?(?:\s+|$)))/g,
        text = String(value || '');
    let at = 0,
        match;
    const append = piece => {
        if (!piece) return;
        const last = runs.at(-1);
        if (last?.type === 'text') last.text += piece;
        else runs.push({
            type: 'text',
            text: piece
        })
    };
    while ((match = boundary.exec(text))) {
        append(text.slice(at, match.index));
        flushRuns(blocks, runs);
        at = boundary.lastIndex
    }
    append(text.slice(at))
}

function sourceDocument(value) {
    const source = cleanSource(value),
        blocks = [],
        runs = [],
        unresolved = [];
    let formulas = 0,
        prose = 0;
    if (!source) return {
        ok: false,
        source,
        blocks,
        unresolved,
        formulas,
        prose,
        singleFormula: false,
        message: '请先粘贴内容或 LaTeX 源码。'
    };
    if (source.length > 30000) return {
        ok: false,
        source,
        blocks,
        unresolved,
        formulas,
        prose,
        singleFormula: false,
        message: '内容过长，请拆成多条记录。'
    };
    if (forbidden.test(source)) return {
        ok: false,
        source,
        blocks,
        unresolved,
        formulas,
        prose,
        singleFormula: false,
        message: '源码包含不支持的命令。'
    };
    for (const token of sourceTokens(source)) {
        if (token.type === 'text') {
            appendTextRuns(blocks, runs, token.value);
            continue
        }
        const checked = validateLatex(token.value, true);
        if (!checked.ok) {
            flushRuns(blocks, runs);
            unresolved.push(token.value);
            blocks.push({
                type: 'formula_text',
                text: token.value || '未转换公式'
            });
            formulas++;
            continue
        }
        if (token.type === 'inline') {
            runs.push({
                type: 'inline_formula',
                latex: checked.latex
            });
            formulas++;
            continue
        }
        const parts = formulaWordParts(checked.latex);
        flushRuns(blocks, runs);
        blocks.push({
            type: 'formula',
            latex: parts.latex,
            label: parts.label
        });
        formulas++
    }
    flushRuns(blocks, runs);
    prose = blocks.filter(block => ['prose', 'rich_prose'].includes(block.type)).length;
    for (const block of blocks) {
        const text = block.type === 'prose' ? block.text : (block.runs || []).map(run => run.text || '').join('');
        if (hasMathSpanDelimiter(text) || /(^|[^\\])\$(?!\d)/.test(text)) unresolved.push(text);
    }
    const singleFormula = blocks.length === 1 && blocks[0].type === 'formula';
    return {
        ok: blocks.length > 0,
        source,
        blocks,
        unresolved,
        formulas,
        prose,
        singleFormula,
        message: unresolved.length ? '有公式未闭合，请检查括号和分隔符。' : singleFormula ? '纯公式预览正常，可以保存。' : prose ? '文字和公式已按原顺序整理，可以保存。' : formulas > 1 ? '多条公式已按原顺序整理，可以保存。' : '内容已整理，可以保存。'
    }
}

if (typeof module !== "undefined") module.exports = {
    sourceDocument
};

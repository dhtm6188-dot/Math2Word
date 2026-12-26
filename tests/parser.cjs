// Copyright (c) 2026 Math2Word contributors
// SPDX-License-Identifier: AGPL-3.0-only
// Separate commercial terms available. See LICENSE and COMMERCIAL.md.

const assert = require("node:assert/strict");
const {sourceDocument: parse} = require("../static/parser.js");
const raw = String.raw;

assert.equal(parse("A plain English sentence.").formulas, 0);
assert.equal(parse("Let $x_i$ be positive.").formulas, 1);
assert.equal(parse(raw`$\alpha$ is a parameter.`).blocks[0].runs[1].text, " is a parameter.");
assert.equal(parse(raw`\frac{1}{x}`).formulas, 1);
assert.equal(parse(raw`设 \(x_i\)，有 \[y_i=x_i^2\tag{2.1}\]`).blocks[1].label, "2.1");
assert.ok(parse(raw`设 \(x_i`).unresolved.length);
assert.ok(parse(raw`设 $x_i`).unresolved.length);
assert.ok(parse(raw`$\frac{1{2}$`).unresolved.length);
assert.equal(parse(raw`\input{private}`).ok, false);
assert.ok(parse(raw`$$\begin{aligned}x&=1\\[6pt]y&=2\end{aligned}$$`).blocks[0].latex.includes(raw`\\[6pt]`));
console.log("Parser checks passed.");

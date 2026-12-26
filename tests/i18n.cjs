// Copyright (c) 2026 Math2Word contributors
// SPDX-License-Identifier: AGPL-3.0-only
// Separate commercial terms available. See LICENSE and COMMERCIAL.md.

const assert = require("node:assert/strict");
const i18n = require("../static/i18n.js");
const {sourceDocument} = require("../static/parser.js");

for (const language of ["zh", "zh-TW", "zh-Hans-CN", "zh-HK"]) {
    assert.equal(i18n.preferred(null, language), "zh");
}
assert.equal(i18n.preferred("en", "zh-CN"), "en");
assert.equal(i18n.preferred("zh", "en-US"), "zh");
assert.equal(i18n.preferred("unknown", "fr-FR"), "en");

const button = {querySelector: () => ({}), setAttribute() {}};
const label = {textContent: "预览", getAttribute: () => "Preview"};
const page = {
    documentElement: {},
    querySelectorAll: selector => selector === "[data-en]" ? [label] : [],
    getElementById: () => button
};
const toggle = i18n.bind(page);
if (i18n.lang !== "en") toggle();
assert.equal(page.documentElement.lang, "en");
assert.equal(label.textContent, "Preview");
assert.equal(i18n.count(1), "1 equation");
assert.equal(i18n.count(0), "0 equations");
assert.match(i18n.count(2, true), /2 editable equations/);
assert.match(i18n.t(sourceDocument("Test $x").message), /incomplete/);
assert.match(i18n.t("第 3 条公式括号不完整，请先校正"), /Equation 3.*braces/);
assert.match(i18n.t("认证失败，请检查密钥、App ID 或模型权限。"), /Authentication failed/);
assert.equal(i18n.t("请填写有效的{field}。", {field: "App ID"}), "Enter a valid value for App ID.");
toggle();
assert.equal(page.documentElement.lang, "zh-CN");
assert.equal(label.textContent, "预览");
assert.equal(i18n.count(1), "1 条公式");
console.log("Language checks passed.");

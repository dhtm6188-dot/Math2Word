# Copyright (c) 2026 Math2Word contributors
# SPDX-License-Identifier: AGPL-3.0-only
# Separate commercial terms available. See LICENSE and COMMERCIAL.md.

"""Run the editor's actual examples through the parser and DOCX exporter."""

import io
import json
import subprocess
import unittest
from pathlib import Path
from xml.etree import ElementTree as ET
from zipfile import ZipFile

from word_export import NS, export_records_docx, inspect_docx_records


class ExampleTests(unittest.TestCase):
    def test_bilingual_examples(self):
        script = """
        const examples = require('./static/examples.js');
        const {sourceDocument} = require('./static/parser.js');
        const katex = require('./static/katex.min.js');
        const cases = [];
        for (const [id, pair] of Object.entries(examples)) {
            for (const lang of ['zh', 'en']) {
                const doc = sourceDocument(pair[lang]);
                if (!doc.ok || doc.unresolved.length) throw Error(id + lang);
                for (const block of doc.blocks) {
                    for (const item of block.runs || [block]) {
                        if (item.latex) katex.renderToString(item.latex, {
                            displayMode: block.type === 'formula',
                            output: 'mathml', strict: 'ignore', trust: false
                        });
                    }
                }
                cases.push([id, lang, doc]);
            }
        }
        console.log(JSON.stringify(cases));
        """
        cases = json.loads(
            subprocess.check_output(
                ["node", "-e", script],
                cwd=Path(__file__).resolve().parents[1],
                timeout=20,
            )
        )
        self.assertEqual(
            {case[0] for case in cases}, {"debt", "preferences", "constrained", "basic"}
        )
        for case, lang, doc in cases:
            with self.subTest(case=case, lang=lang):
                content = export_records_docx([{"blocks": doc["blocks"]}])
                info = inspect_docx_records(content)
                self.assertEqual(info["pictures"], 0)
                self.assertEqual(info["equations"], doc["formulas"])
                self.assertIn(doc["source"].splitlines()[0], info["visible_text"])
                with ZipFile(io.BytesIO(content)) as z:
                    root = ET.fromstring(z.read("word/document.xml"))
                if case == "debt":
                    self.assertEqual(len(root.findall(".//m:groupChr", NS)), 4)
                    self.assertEqual(len(root.findall(".//m:f", NS)), 2)
                elif case == "preferences":
                    self.assertGreaterEqual(info["equations"], 30)
                elif case == "constrained":
                    self.assertEqual(len(root.findall(".//m:m", NS)), 3)
                    self.assertIn("(3.1)", info["visible_text"])
                    self.assertIn("(3.2)", info["visible_text"])

# Math2Word

**[Try online](https://dhtm6188-dot.github.io/Math2Word/)** · **English** · [简体中文](README.zh-CN.md) · [AGPL-3.0-only](LICENSE) · [Commercial licensing](COMMERCIAL.md) · [Contributing](CONTRIBUTING.md)

Turn prose and LaTeX into a Word document with **editable equations**. Paste a derivation, preview the math in your browser and download a DOCX. **Recognize a single equation from an image and export it locally without an account or API key.** Mathpix and other vision APIs remain optional for mixed pages and review.

**Interface language** · Math2Word opens in English by default. Select **中文** at the top right for Simplified Chinese or **English** to switch back. Your browser remembers the choice. Your text and equations stay unchanged.

## [Open Math2Word in your browser](https://dhtm6188-dot.github.io/Math2Word/)

No installation, account or API key is required. Try an example or paste LaTeX and click **Export to Word**. Your text, images and DOCX are processed in the browser. Download or copy your work before refreshing.

For a screenshot, choose **Image OCR → Try sample image → Download model → Recognize locally**. This optional download is about 131 MB. The browser may cache the files until site data is cleared or evicted. For larger images, select one equation at a time. Use a recent desktop Chrome or Edge with WebAssembly support.

![Online workspace with LaTeX source and editable equation preview](docs/browser-en.png)

The browser edition converts KaTeX MathML to native Word equations. Check complex layouts after export. Some LaTeX commands and alignments differ from the Python edition, which uses Pandoc. For Mathpix, a custom vision API or second-pass review, use the [local Python edition](#local-python-edition).

## Try editing the equations in Word

Download a DOCX and click an equation to change a subscript, numerator or matrix entry. Each document was exported directly from the [built-in LaTeX examples](static/examples.js). These examples demonstrate typesetting and Word conversion without running OCR.

| Download DOCX | What to try |
| --- | --- |
| [Debt and insurance](docs/examples/debt-en.docx) | Edit the denominator inside a conditional expectation and inspect the nested braces and labels. |
| [Preference proof](docs/examples/preferences-en.docx) | Follow a proof with 30 inline equations and one display equation, including sets, preference relations and equivalences. |
| [Restricted least squares](docs/examples/constrained-en.docx) | Change a block matrix entry and check the two annotated factors and equation numbers (3.1) and (3.2). |

| Preference proof | Restricted least squares |
| --- | --- |
| ![Inline equations inside a proof](docs/examples/preferences-en-card.png) | ![Block matrices and equation numbers](docs/examples/constrained-en-card.png) |

## Local Python edition

Use Python 3.11 and a recent browser. The first install needs internet access. The Python dependencies include a Pandoc binary. No Word installation, TeX distribution or Node.js runtime is required to run the app.

### macOS and Linux

```sh
python3.11 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
python app.py
```

### Windows PowerShell

```powershell
py -3.11 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe app.py
```

Open [the local workspace](http://127.0.0.1:8765/). Click **Export to Word** to export the sample or **Clear** to clear it. Use Ctrl+C in your terminal to stop the server. Keep the development server on your own machine.

## Try a derivation

```tex
For observations $x_i$ with sample size \(n\), the sample mean is
\[
\bar{x} = \frac{1}{n}\sum_{i=1}^n x_i \tag{1}
\]
```

Use `$…$` or `\(…\)` for inline math and `$$…$$` or `\[…\]` for display math. Paste the original LaTeX delimiters, especially when copying AI answers. Prose is treated as plain text. The editor does not import full Markdown or LaTeX projects.

The editor accepts up to 30,000 characters per document and 12,000 per equation. Complex macros may fail. KaTeX and Pandoc can render the same input differently. Check the result in Word, especially signs, indices and equation numbers. Copy or export your work before refreshing the page.

## Offline image recognition in the Python edition

**Choosing a recognition mode**

- Use **Local formula** for a clear, isolated equation or when the image must stay on your computer.
- For complex equations, block matrices or mixed pages, consider **Mathpix** with a vision model for a **Second pass** if you can share the material. Both services may charge fees. Mathpix receives the full image. The reviewer receives the full image and the draft. To share only a region, crop the file outside the app first.

**Accuracy limits** · All nine images in our offline test produced editable Word equations. The model missed an English label in a debt equation and put one subscript at the wrong level in a block matrix. In a separate screenshot test, it read `≥` as `>`. Export success alone cannot establish transcription accuracy.

We have not benchmarked the local model against Mathpix plus a vision reviewer on the same images. A second pass gives you another version to compare. Both passes can make the same mistake. Before using the result in a paper, exam or report, check signs, inequalities, indices and matrix entries against the original.

### Using local OCR

1. Choose **Image OCR → Local formula**. Download the model once (about 120 MB from Hugging Face). If upgrading, first reinstall the dependencies and restart the server.
2. Drop or paste a PNG, JPEG or WebP image up to 10 MB and 20 megapixels, or choose **Try sample image**. The [sample](static/formula-example.png) goes through the same inference path as other images.
3. Click **Recognize locally** for a single equation. For a page, choose **Select formula**, drag around one equation including indices, then choose **Use selection → Recognize selection**.
4. Compare the result with the image. Edit the LaTeX under **Text & math** before exporting. Each result replaces the example or appends to your text.

![A local transcription of the quadratic formula](docs/local-ocr-en.png)

[Pix2Text-MFR 1.5](https://huggingface.co/breezedeus/pix2text-mfr-1.5) runs on CPU with ONNX Runtime. This mode recognizes one formula at a time. It does not segment full pages.

**Privacy and setup** · In local mode, the browser sends your image only to the local server. There is no cloud fallback. The download request fetches fixed files without sending an image. Cropping applies only to local recognition. Switching to the API service sends the full image when you start recognition.

To prepare the cache, run `python local_ocr.py` on a connected machine. For manual setup, copy `encoder_model.onnx`, `decoder_model.onnx` and `tokenizer.json` from the [pinned revision](https://huggingface.co/breezedeus/pix2text-mfr-1.5/tree/1cef9f0bdcd6a4c63df7de1311fb0894593340cc) into `.cache/math2word/pix2text-mfr-1.5/` under your home directory. Alternatively, set `M2W_MODEL_DIR` to the directory containing the three files. [local_ocr.py](local_ocr.py) checks file sizes and SHA-256 digests. Model weights are downloaded separately. The real inference test runs when the model is cached.

## Optional API recognition and review

Open **API settings** at the top right. Pick a provider, optionally enable **Second pass**, then click **Apply settings**. Applying settings makes no external request. Each optional connection test submits one built-in equation image after confirmation and may incur a charge.

| Option | Credentials and protocol |
| --- | --- |
| Mathpix | Enter your App ID and App Key. The endpoint is fixed to [Mathpix v3/text](https://docs.mathpix.com/reference/post-v3-text). |
| Custom vision model | Enter the full Chat Completions URL, model ID and API key. The endpoint must accept an inline PNG in an `image_url` part and return non-streaming text. Leave the key blank for services without authentication. |
| Environment | Available when a vision endpoint and model were configured at startup. |

Use HTTPS for remote services. Enter the full endpoint path, without credentials or query parameters. Changing the address clears the associated key field.

![Settings for Mathpix and a separate vision reviewer](docs/api-settings-en.png)

Select **Image OCR → API service** to paste, drop or choose a PNG, JPEG or WebP file up to 10 MB and 20 megapixels. Check the listed destinations before starting recognition. Images are re-encoded and resized as needed. Large images for Mathpix receive additional compression. Accepted results replace the sample or append to your document.

### Second pass

Off by default. After a successful first pass, the reviewer receives the prepared image and that image's transcription. Mathpix requires a separate vision reviewer. For a custom vision service, you can reuse it or choose another model. Each call can incur fees.

Click the image to enlarge it. Compare the two versions and choose **Use draft** or **Use reviewed text**. If review fails, keep the initial text or click **Retry review only** to repeat only the second request. Agreement does not guarantee accuracy.

### Credentials and privacy

Settings entered in the UI live in the current tab's memory. Refresh, close the page or click **Clear settings** to clear them. The app does not persist those keys in browser storage or files. On each test or recognition request, the browser sends only the relevant configuration to your local Python server, which contacts the selected provider. Use trusted endpoints and a trusted local installation. Existing editor content is not included. Check provider retention policies and fees before sending private material.

For an optional startup default, use the following environment variables. If needed, set `M2W_OCR_KEY` separately. The environment key stays bound to its configured endpoint and is never sent to the browser. Clearing page settings does not unset environment variables. Reloading selects local recognition. Switch to API service to use the environment configuration.

```sh
export M2W_OCR_URL=http://127.0.0.1:8000/v1/chat/completions
export M2W_OCR_MODEL=your-vision-model
python app.py
```

## Building the GitHub Pages site

Maintainers can run `python build_pages.py` after installing the Python dependencies and serve `site-build/` with a static server. The build verifies upstream files and copies only public assets. GitHub Actions runs the browser checks in [tests/pages.cjs](tests/pages.cjs) before deploying. The browser client itself needs no Python.

## Licensing

Copyright © 2026 Math2Word contributors.

You can use the project under the [GNU AGPL version 3 only](LICENSE), including commercially, at no license fee. If you distribute covered software, follow the applicable notice, licensing and source requirements. If you modify the program and users interact with that version over a network, prominently offer those users free access to its complete Corresponding Source under section 13.

For terms that allow a covered integration to stay proprietary, [request a separate commercial agreement](COMMERCIAL.md). Contact **[dht6331@163.com](mailto:dht6331@163.com)**. The repository itself grants no proprietary license. [Third-party components](THIRD_PARTY.md) retain their own licenses.

See [Contributing](CONTRIBUTING.md) for tests and the contribution process.

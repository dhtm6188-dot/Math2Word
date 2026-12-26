# Third-party notices · 第三方组件

The Math2Word dual license covers only material the licensors are entitled to license. Each third-party component retains its own terms under either option.

Math2Word 的双授权仅覆盖权利人有权授权的部分。第三方组件遵循各自的许可证。商业授权不替代这些许可。

## Included in this repository · 随仓库提供

[KaTeX 0.19.2](https://github.com/KaTeX/KaTeX/tree/v0.19.2) provides the local preview. The unmodified browser build [katex.min.js](static/katex.min.js) comes from the KaTeX npm distribution. Its [MIT copyright and permission notice](static/LICENSE-KaTeX) accompanies the file. Keep the notice with copies or substantial portions of the software.

## Browser edition · 在线版

The GitHub Pages deployment serves [ONNX Runtime Web 1.22.0](https://www.npmjs.com/package/onnxruntime-web/v/1.22.0) under the [MIT license](pages/licenses/ort-LICENSE) with its [third-party notices](pages/licenses/ort-ThirdPartyNotices.txt). It also serves the pinned Pix2Text-MFR model and [upstream MIT notice](pages/licenses/pix2text-LICENSE). The browser downloads the model and WebAssembly runtime on request. These binaries are excluded from the source archive.

GitHub Pages 部署包含 ONNX Runtime Web 和固定版本的 Pix2Text-MFR 模型，相关许可与声明随站点一起部署。用户选择下载后，浏览器才会获取识别模型和 WebAssembly 运行组件。源码包不包含这些二进制文件。

## Installed separately · 安装时获取

[requirements.txt](requirements.txt) lists the direct Python dependencies. Their distributions and the Pandoc executable are downloaded during installation. They are not bundled in this source archive.

| Component · 组件 | License · 许可 | Purpose · 用途 |
| --- | --- | --- |
| [NumPy 2.4.4](https://pypi.org/project/numpy/2.4.4/) | BSD-3-Clause, 0BSD, MIT, Zlib, CC0-1.0 | Pixel and tensor operations / 图像与张量处理 |
| [ONNX Runtime 1.24.4](https://pypi.org/project/onnxruntime/1.24.4/) | MIT | Local inference / 本地推理 |
| [Flask 3.1.3](https://pypi.org/project/Flask/3.1.3/) | BSD-3-Clause | Local server / 本地服务 |
| [Pillow 13.0.0](https://pypi.org/project/pillow/13.0.0/) | MIT-CMU | Image preparation / 图片处理 |
| [Requests 2.34.2](https://pypi.org/project/requests/2.34.2/) | Apache-2.0 | Vision requests / 识别请求 |
| [pypandoc-binary 1.17](https://pypi.org/project/pypandoc-binary/1.17/) | MIT for the Python wrapper | Locate Pandoc / 查找 Pandoc |
| [Pandoc 3.9](https://github.com/jgm/pandoc/blob/3.9/pandoc.cabal) | [GPL-2.0-or-later](https://github.com/jgm/pandoc/blob/3.9/COPYING.md) | Separate process for Word export / 独立进程生成 Word |

Before distributing an installer, container or binary bundle, check the terms and notices of the versions actually shipped, including transitive dependencies and bundled native libraries. Review the license, notices and corresponding-source requirements for Pandoc separately.

如果将程序连同依赖打包成安装器、容器镜像或其他发行物，请核对实际分发版本、传递依赖、附带的原生库及其许可义务。尤其要单独检查 Pandoc 可执行文件的许可、版权声明与对应源码要求。

User-configured vision services and models have their own terms. No weights or shared credentials are supplied.

用户自行配置的识别服务和模型受相应提供方条款约束。仓库不含模型权重或共享账户。

## Separately downloaded model · 单独下载的模型

The [upstream model card](https://huggingface.co/breezedeus/pix2text-mfr-1.5) identifies the model license as MIT. The two ONNX files and tokenizer are fetched separately on request. Keep upstream copyright and license notices if redistributing them.

[Pix2Text-MFR 1.5](https://huggingface.co/breezedeus/pix2text-mfr-1.5/tree/1cef9f0bdcd6a4c63df7de1311fb0894593340cc) 来自 [Pix2Text](https://github.com/breezedeus/Pix2Text) 项目。上游模型卡标明 MIT 许可。程序按需下载权重和词表，项目源码包不包含这些文件。再分发时请遵循上游许可并保留相关声明。

# port/js/
> L2 | 父级: ../../AGENTS.md

液态透镜滑块的 1:1 移植。运行：`python3 -m http.server` 后开 index.html（three@0.126 / gsap 走 CDN importmap）。

成员清单
shaders.js: 全部 GLSL 字符串。frag = 核心液态透镜（圆角盒 SDF + 1/d 折射 + RGB 三通道色散 + 11 点加权模糊），fragment = 卡片胶囊遮罩 + cover 填充，textFrag = 文字高斯模糊
App.js: 入口。双场景管线 mediaScene→renderTarget→全屏透镜 quad；滚动阻尼 damp(0.09)、150ms debounce 吸附、wheel/touch 输入
Media.js: 单卡片。DOM <img> rect 镜像为 plane，ps/ns uniform 同步，loop() 无限循环复位
TextRender.js: DOM 文本→canvas 纹理→模糊 quad（原站置 visible=false，仅保留结构）

渲染管线: 卡片平面(胶囊遮罩) → FBO → 液态透镜后处理(折射+色散+模糊+暗角) → 屏幕

[PROTOCOL]: 变更时更新此头部，然后检查 AGENTS.md

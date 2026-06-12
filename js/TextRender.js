/**
 * [INPUT]: 依赖 three 的 CanvasTexture/ShaderMaterial/Mesh，依赖 ./shaders 的 vert/textFrag
 * [OUTPUT]: 对外提供 TextRender 类 — DOM 文本 → canvas 纹理 → 高斯模糊 quad
 * [POS]: port 的文字渲染器，被 Media.js 实例化（material.visible=false，原站即如此）
 * [PROTOCOL]: 变更时更新此头部，然后检查 AGENTS.md
 */
import * as THREE from "three";
import { vert, textFrag } from "./shaders.js";

export default class TextRender {
  constructor({ line, scene, autoResize = true, geometry, trim = true }) {
    this.line = line;
    this.scene = scene;
    this.autoResize = autoResize;
    this.geometry = geometry;

    this.text = trim
      ? this.line.textContent.replace(/\s+/g, " ").trim()
      : this.line.textContent;
    this.styles = window.getComputedStyle(this.line);

    this.canvas = document.createElement("canvas");
    this.ctx = this.canvas.getContext("2d", { alpha: true });

    this._measure();
    this._createMesh();
    this._render();
    this._setupResize();
  }

  _measure() {
    if (!this.line || !this.line.isConnected) return false;

    this.bounds = this.line.getBoundingClientRect();

    const { fontSize, fontFamily, color } = window.getComputedStyle(this.line);
    this.fontSizePx = parseFloat(fontSize);
    this.letterSpacing =
      parseFloat(this.styles?.letterSpacing || this.line.style.letterSpacing) ||
      0;

    this.fontFamily = fontFamily;
    this.color = color;
    this.font = `${this.fontSizePx}px ${this.fontFamily}`;

    const ctx = this.ctx;
    ctx.font = this.font;

    const m = ctx.measureText(this.text);
    this.ascent = m.actualBoundingBoxAscent;
    this.descent = m.actualBoundingBoxDescent;
    this.glyphHeight = this.ascent + this.descent;

    this.domWidth = this.bounds.width;
    this.domHeight = this.bounds.height;

    this.dpr = Math.min(window.devicePixelRatio, 2);

    return true;
  }

  _render() {
    const canvasWidth = Math.max(1, Math.ceil(this.domWidth * this.dpr));
    const canvasHeight = Math.max(1, Math.ceil(this.domHeight * this.dpr));

    const sizeChanged =
      this.canvas.width !== canvasWidth || this.canvas.height !== canvasHeight;

    if (sizeChanged) {
      this.canvas.width = canvasWidth;
      this.canvas.height = canvasHeight;
    }

    const ctx = this.ctx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    ctx.fillStyle = "white";
    ctx.font = this.font;
    ctx.textBaseline = "alphabetic";

    const extra = this.domHeight - this.glyphHeight;
    const y = this.ascent + extra * 0.5;

    let x = 0;
    for (const char of this.text) {
      const m = ctx.measureText(char);
      ctx.fillText(char, x, y);
      x += m.width + this.letterSpacing;
    }

    if (!this.texture || sizeChanged) {
      if (this.texture) {
        this.texture.dispose();
        this.texture = null;
      }
      if (this.material?.uniforms?.tex) {
        this.material.uniforms.tex.value = null;
      }

      this.texture = new THREE.CanvasTexture(this.canvas);
      this.texture.minFilter = THREE.LinearFilter;
      this.texture.magFilter = THREE.LinearFilter;
      this.texture.generateMipmaps = false;
      this.texture.wrapS = THREE.ClampToEdgeWrapping;
      this.texture.wrapT = THREE.ClampToEdgeWrapping;

      this.material.uniforms.tex.value = this.texture;
    }

    this.texture.needsUpdate = true;
  }

  _createMesh() {
    this.material = new THREE.ShaderMaterial({
      vertexShader: vert,
      fragmentShader: textFrag,
      transparent: true,
      uniforms: { tex: { value: null } },
      depthWrite: false,
    });

    this.mesh = new THREE.Mesh(this.geometry, this.material);
    this.mesh.scale.set(this.domWidth, this.domHeight, 1);

    this.scene.add(this.mesh);
    this._updatePos();
  }

  _updatePos() {
    this.b = this.bounds;
    this.mesh.position.x =
      this.b.left - window.innerWidth / 2 + this.b.width / 2;
    this.mesh.position.y =
      -this.b.top + window.innerHeight / 2 - this.b.height / 2;
  }

  _setupResize() {
    if (!this.autoResize) return;

    this._resizeInitialized = false;
    this._handleResize = this._handleResize.bind(this);

    this.resizeObserver = new ResizeObserver(() => {
      if (!this._resizeInitialized) {
        this._resizeInitialized = true;
        return;
      }
      this._handleResize();
    });

    this.resizeObserver.observe(this.line);
    window.addEventListener("resize", this._handleResize);
  }

  _handleResize() {
    if (!this._measure()) return;
    this._render();
    this.mesh.scale.set(this.domWidth, this.domHeight, 1);
    this._updatePos();
  }
}

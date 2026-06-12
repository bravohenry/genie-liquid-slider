/**
 * [INPUT]: 依赖 three 的 ShaderMaterial/Mesh/Image，依赖 ./shaders 的 vertex/fragment，依赖 ./TextRender
 * [OUTPUT]: 对外提供 Media 类 — DOM <img> 镜像为胶囊遮罩 plane，含无限循环复位逻辑
 * [POS]: port 的单卡片单元，被 App.js 按 img 数量实例化进 mediaScene
 * [PROTOCOL]: 变更时更新此头部，然后检查 AGENTS.md
 */
import * as THREE from "three";
import { vertex, fragment } from "./shaders.js";
import TextRender from "./TextRender.js";

export default class Media {
  constructor({ el, scene, geometry, loader, mainScene, text, index }) {
    this.el = el;
    this.scene = scene;
    this.geometry = geometry;
    this.loader = loader;
    this.text = text;
    this.mainScene = mainScene;
    this.index = index;

    const item = new TextRender({
      line: this.text,
      geometry: this.geometry,
      scene: this.mainScene,
    });
    item.material.visible = false;

    if (this.index > 0) this.text.style.opacity = "0";

    this.createMesh();
  }

  createMesh() {
    const texture = this.loader.load(this.el.src);
    this.material = new THREE.ShaderMaterial({
      uniforms: {
        tex: { value: texture },
        ns: { value: new THREE.Vector2() },
        ps: { value: new THREE.Vector2() },
      },
      transparent: true,
      side: THREE.DoubleSide,
      vertexShader: vertex,
      fragmentShader: fragment,
    });

    this.mesh = new THREE.Mesh(this.geometry, this.material);
    this.scene.add(this.mesh);

    const image = new Image();
    image.src = this.el.src;
    image.onload = (_) => {
      this.material.uniforms.ns.value.set(
        image.naturalWidth,
        image.naturalHeight,
      );
    };
    this.mesh.frustumCulled = false;
  }

  cb() {
    this.b = this.el.getBoundingClientRect();
    this.us();
  }

  us() {
    this.mesh.scale.set(this.b.width, this.b.height, 1);
    this.material.uniforms.ps.value.set(this.b.width, this.b.height);
    this.ux();
    this.uy();
  }

  rs(container, mobile) {
    this.cb();

    this.container = container;

    const { left, right, width } = this.b;

    this.el.style.transform = `translateX(${0}px)`;

    this.ct = 0;
    this.dt = 0;
    this.s = 0;

    this.left = width + left;
    this.right = right - width - window.innerHeight * (mobile ? 1 : 2);
  }

  ux(s = 0) {
    this.mesh.position.x =
      -s + this.b.left - window.innerWidth / 2 + this.b.width / 2;
  }

  uy() {
    this.mesh.position.y =
      -this.b.top + window.innerHeight / 2 - this.b.height / 2;
  }

  loop(s, side) {
    this.s = s - this.dt;
    this.ux(this.s);

    if (side === "up") {
      if (this.left - this.s < 0) {
        this.ct += 1;
        this.dt = this.container * this.ct;
      }
    }

    if (side === "down") {
      if (this.right - this.s > 0) {
        this.ct -= 1;
        this.dt = this.container * this.ct;
      }
    }
  }
}

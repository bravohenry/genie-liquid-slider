/**
 * [INPUT]: 依赖 three（WebGLRenderer/RenderTarget/PerspectiveCamera）、gsap（CTA/blur 动效）、./Media、./shaders
 * [OUTPUT]: 对外提供 Sketch 类并自启动 — 双场景渲染：mediaScene→FBO→液态透镜全屏 quad
 * [POS]: port 的入口与调度核心；滚动阻尼、循环复位、贴卡吸附、渲染管线全在此
 * [PROTOCOL]: 变更时更新此头部，然后检查 AGENTS.md
 */
import * as THREE from "three";
import gsap from "gsap";

import { vert, frag } from "./shaders.js";
import Media from "./Media.js";

// lodash 替身：行为与原站 debounce(fn, 150) / map 一致
const debounce = (fn, wait) => {
  let t;
  return (...args) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...args), wait);
  };
};

export const damp = (a, b, k = 0.09, r = 1) => {
  const t = 1 - Math.exp(Math.log(1 - k) * r);
  return a + (b - a) * t;
};

export default class Sketch {
  constructor({ dom }) {
    this.container = dom;

    this.width = this.container.offsetWidth;
    this.height = this.container.offsetHeight;
    this.dpr = Math.min(window.devicePixelRatio, 2);

    this.time = 0;
    this.isPlaying = true;
    this.isResizing = false;
    this.triggered = false;
    this.side = "down";

    this.s = { c: 1, t: 0 };

    this.prev = 0;
    this.targPrev = 0;
    this.vel = 0;

    this.mouse = new THREE.Vector2();
    this.clock = { last: performance.now(), deltaRatio: 1 };

    this.onCheckDebounced = debounce(this.onCheck, 150);

    this.init();
  }

  init() {
    this.createRenderer();
    this.createScenes();
    this.createCamera();
    this.createResources();
    this.createMedias();
    this.createFrame();
    this.resize();
    this.addEventListeners();

    this.render();
  }

  isMobile() {
    const ua = navigator.userAgent;
    return (
      /Android|iPhone|iPod|BlackBerry|IEMobile|Opera Mini/i.test(ua) ||
      (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)
    );
  }

  createRenderer() {
    this.renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
    this.renderer.setPixelRatio(this.dpr);
    this.renderer.setSize(this.width, this.height);
    this.renderer.setClearColor(0x000000, 1);
    this.container.appendChild(this.renderer.domElement);
  }

  createScenes() {
    this.scene = new THREE.Scene();
    this.mediaScene = new THREE.Scene();
    this.mediaGroup = new THREE.Group();
    this.mediaScene.add(this.mediaGroup);
  }

  createCamera() {
    this.camera = new THREE.PerspectiveCamera(
      70,
      this.width / this.height,
      100,
      2000,
    );
    this.camera.position.set(0, 0, 600);
  }

  createResources() {
    this.loader = new THREE.TextureLoader();
    this.geometry = new THREE.PlaneGeometry(1, 1, 1, 1);

    this.blurText = document.querySelector(".blur");
    this.cta = document.querySelector(".cta a");

    this.renderTarget = new THREE.WebGLRenderTarget(
      this.width * this.dpr,
      this.height * this.dpr,
      {
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        format: THREE.RGBAFormat,
        type: THREE.UnsignedByteType,
      },
    );
  }

  createMedias() {
    const images = [...document.querySelectorAll("img")];
    const texts = [...document.querySelectorAll(".prompt-text")];

    this.store = images.map(
      (el, index) =>
        new Media({
          el,
          scene: this.mediaGroup,
          mainScene: this.scene,
          geometry: this.geometry,
          loader: this.loader,
          text: texts[index],
          index,
        }),
    );
  }

  createFrame() {
    this.material = new THREE.ShaderMaterial({
      uniforms: {
        tex: { value: null },

        resolution: {
          value: new THREE.Vector2(
            this.width * this.dpr,
            this.height * this.dpr,
          ),
        },

        uMouse: { value: new THREE.Vector2(0.5, 0.5) },

        zm: { value: 1 },
        blur: { value: 24 },

        rf: { value: 1.971 },
        dp: { value: 0.25 },

        colSt: { value: 0.35 },
        col: { value: new THREE.Color("#000000") },
      },

      side: THREE.DoubleSide,
      vertexShader: vert,
      fragmentShader: frag,
    });

    this.frame = new THREE.Mesh(this.geometry, this.material);
    this.scene.add(this.frame);
  }

  resize = () => {
    clearTimeout(this.resizeTimer);
    this.isResizing = true;

    let vh = window.innerHeight * 0.01;
    document.documentElement.style.setProperty("--vh", vh + "px");

    this.mobile = this.isMobile();
    this.mobile
      ? document.documentElement.classList.add("mobile")
      : document.documentElement.classList.remove("mobile");

    this.width = this.container.offsetWidth;
    this.height = this.container.offsetHeight;
    this.dpr = Math.min(window.devicePixelRatio, 2);

    this.resizeRenderer();
    this.resizeCamera();
    this.resizeRenderTarget();
    this.resizeFrame();
    this.resizeMedias();

    this.resizeTimer = setTimeout(() => {
      this.isResizing = false;
    }, 50);
  };

  resizeRenderer() {
    this.renderer.setPixelRatio(this.dpr);
    this.renderer.setSize(this.width, this.height);
  }

  resizeCamera() {
    this.camera.aspect = this.width / this.height;
    this.camera.fov = 2 * Math.atan(this.height / 2 / 600) * (180 / Math.PI);
    this.camera.updateProjectionMatrix();
  }

  resizeRenderTarget() {
    this.renderTarget.setSize(this.width * this.dpr, this.height * this.dpr);
    this.material.uniforms.resolution.value.set(
      this.width * this.dpr,
      this.height * this.dpr,
    );
  }

  resizeFrame() {
    this.frame.scale.set(this.width, this.height, 1);
  }

  resizeMedias() {
    const containerWidth = document
      .querySelector(".container")
      .getBoundingClientRect().width;

    this.s.c = 0;
    this.s.t = 0;

    this.rem = (window.innerWidth / (this.mobile ? 375 : 1920)) * 10;

    this.store.forEach((media) => {
      media.rs(containerWidth + 2.4 * this.rem, this.mobile);
    });
  }

  updateDeltaRatio() {
    const now = performance.now();
    this.clock.deltaRatio = (now - this.clock.last) / (1000 / 60);
    this.clock.last = now;
  }

  updateScroll() {
    this.s.c = damp(this.s.c, this.s.t, 0.09, this.clock.deltaRatio);
    const direction = Math.sign(this.s.t - this.s.c);
    this.side = direction > 0 ? "up" : "down";
  }

  updateMedias() {
    this.store.forEach((media) => {
      media.loop(this.s.c, this.side);
    });
  }

  renderToTexture() {
    this.renderer.setRenderTarget(this.renderTarget);
    this.renderer.render(this.mediaScene, this.camera);
    this.renderer.setRenderTarget(null);
    this.material.uniforms.tex.value = this.renderTarget.texture;
  }

  render = () => {
    if (!this.isPlaying) return;

    this.time += 0.05;
    this.updateDeltaRatio();

    if (!this.isResizing) {
      this.updateScroll();
      this.updateMedias();
    }

    this.renderToTexture();
    this.renderer.render(this.scene, this.camera);

    requestAnimationFrame(this.render);
  };

  onWheel = (e) => {
    this.s.t += e.deltaY;
    this.blur();
    this.triggered = true;
    this.onCheckDebounced();
  };

  onCheck = () => {
    const width = this.store[0].b.width + 2.4 * this.rem;
    const itemIndex = Math.round(this.s.t / width);
    const snapped = width * itemIndex;

    const total = this.store.length;
    const clampedIndex = ((itemIndex % total) + total) % total;

    this.unBlur(clampedIndex);
    this.s.t = snapped;
  };

  unBlur(clampedIndex) {
    this.store.forEach((media, index) => {
      media.text.style.opacity = index === clampedIndex ? "1" : "0";
    });
    this.triggered = false;
    gsap.to(this.blurText, { filter: "blur(0px)" });
  }

  blur() {
    if (this.triggered) return;
    gsap.to(this.blurText, { filter: "blur(8px)" });
  }

  onPointerMove = (e) => {
    this.mouse.set(
      e.clientX - window.innerWidth * 0.5,
      1 - (e.clientY - window.innerHeight * 0.5),
    );
    this.material.uniforms.uMouse.value.set(
      e.clientX / window.innerWidth,
      1.0 - e.clientY / window.innerHeight,
    );
  };

  killCtaTweens() {
    gsap.killTweensOf([".cta p", ".cta-icon path", ".cta-icon-hover path"]);
  }

  onEnter = () => {
    if (this.mobile) return;
    this.killCtaTweens();

    gsap.to(".cta p", { x: "2rem", duration: 0.7, ease: "power3.inOut" });
    gsap.to(".cta-icon path", { x: "200%", ease: "power1.out", duration: 0.7 });
    gsap.fromTo(
      ".cta-icon-hover path",
      { x: "-200%" },
      {
        x: "0%",
        ease: "power3.inOut",
        duration: 0.7,
        delay: 0.1,
        onComplete: () => {
          this.isCtaHovered = true;
        },
      },
    );
  };

  onLeave = () => {
    this.killCtaTweens();

    gsap.to(".cta p", { x: "0", duration: 0.7, ease: "power3.inOut" });
    gsap.fromTo(
      ".cta-icon path",
      { x: "-200%" },
      { x: "0%", ease: "power3.inOut", duration: 0.7, delay: 0.1 },
    );
    gsap.to(".cta-icon-hover path", {
      x: this.isCtaHovered ? "200%" : "-200%",
      ease: "power1.out",
      duration: 0.7,
    });

    this.isCtaHovered = false;
  };

  addEventListeners() {
    window.addEventListener("resize", this.resize.bind(this));
    window.addEventListener("pointermove", this.onPointerMove.bind(this));
    window.addEventListener("wheel", this.onWheel.bind(this));
    window.addEventListener("touchstart", this.down.bind(this));
    window.addEventListener("touchmove", this.move.bind(this));
    window.addEventListener("touchend", this.up.bind(this));

    if (this.cta) {
      this.cta.addEventListener("mouseenter", this.onEnter.bind(this));
      this.cta.addEventListener("mouseleave", this.onLeave.bind(this));
    }
  }

  down(e) {
    this.isDown = true;
    this.momentum = false;
    this.vel = 0;

    const s = e.changedTouches[0];
    this.start = s.pageX;
    this.targPrev = this.s.t;
    this.prev = s.pageX;
  }

  move(e) {
    if (!this.isDown) return;
    const t = e.changedTouches[0];
    const y = t.pageX;
    if (Math.abs(y - this.start) < 10) return;

    const dy = y - this.prev;
    this.vel = dy;

    this.s.t = -(y - this.start) * 3 + this.targPrev;
    this.prev = y;
  }

  up() {
    this.isDown = false;
    this.momentum = true;
    this.onCheckDebounced();
  }
}

new Sketch({ dom: document.getElementById("gl") });

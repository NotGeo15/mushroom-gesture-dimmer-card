/* dist/mushroom-gesture-dimmer.js
   (Editor + Card in one file for HACS/frontend resource)
*/

/* =========================
   mushroom-gesture-dimmer-editor.js
   ========================= */

class MushroomGestureDimmerEditor extends HTMLElement {
  setConfig(config) {
    this._config = { ...config };
    this._render();
  }

  set hass(hass) {
    this._hass = hass;
    if (this.isConnected) this._render();
  }

  get value() {
    return this._config;
  }

  _fireChanged() {
    this.dispatchEvent(
      new CustomEvent("config-changed", {
        detail: { config: this._config },
        bubbles: true,
        composed: true,
      })
    );
  }

  _entitiesByDomain(domain) {
    if (!this._hass) return [];
    return Object.keys(this._hass.states).filter((eid) => eid.startsWith(domain + "."));
  }

  _render() {
    if (!this._hass || !this._config) return;

    if (!this._root) {
      this._root = this.attachShadow({ mode: "open" });
      this._root.innerHTML = `
        <style>
          .row { display: grid; gap: 10px; margin: 10px 0; }
          label { font-size: 12px; opacity: 0.8; }
          input, select, textarea {
            width: 100%;
            padding: 10px;
            border-radius: 10px;
            border: 1px solid var(--divider-color);
            background: var(--card-background-color);
            color: var(--primary-text-color);
            box-sizing: border-box;
          }
          textarea { min-height: 80px; resize: vertical; font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace; }
          .hint { font-size: 12px; opacity: 0.7; }
          code { font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace; }
        </style>

        <div class="row">
          <label>Entity (controls color + more-info)</label>
          <select id="entity"></select>
        </div>

        <div class="row">
          <label>Tap action</label>
          <select id="tap_action">
            <option value="more-info">more-info</option>
            <option value="toggle">toggle</option>
          </select>
        </div>

        <div class="row">
          <label>Control entities (optional, comma-separated)</label>
          <input id="control_entities" placeholder="light.a, light.b, light.c" />
          <div class="hint">If empty, it controls just Entity above.</div>
        </div>

        <div class="row">
          <label>Hold ms</label>
          <input id="hold_ms" type="number" min="0" step="10" />
        </div>

        <div class="row">
          <label>Sensitivity</label>
          <input id="sensitivity" type="number" step="0.05" />
        </div>

        <div class="row">
          <label>Throttle ms</label>
          <input id="throttle_ms" type="number" min="0" step="10" />
        </div>

        <div class="row">
          <label>Icon zone width</label>
          <input id="icon_zone_width" type="number" min="0" step="1" />
        </div>

        <div class="row">
          <label>Height</label>
          <input id="height" type="number" min="1" step="1" />
        </div>

        <div class="row">
          <label>Nested card YAML (advanced)</label>
          <textarea id="card_yaml" placeholder="type: custom:mushroom-light-card&#10;entity: light.example"></textarea>
          <div class="hint">Paste YAML for <code>card:</code>.</div>
        </div>
      `;
    }

    const q = (id) => this._root.getElementById(id);

    const entitySel = q("entity");
    const entities = this._entitiesByDomain("light");
    entitySel.innerHTML =
      `<option value=""></option>` +
      entities.map((e) => `<option value="${e}">${e}</option>`).join("");

    q("entity").value = this._config.entity || "";
    q("tap_action").value = this._config.tap_action || "more-info";
    q("control_entities").value = (this._config.control_entities || []).join(", ");
    q("hold_ms").value = this._config.hold_ms ?? 160;
    q("sensitivity").value = this._config.sensitivity ?? 1.1;
    q("throttle_ms").value = this._config.throttle_ms ?? 300;
    q("icon_zone_width").value = this._config.icon_zone_width ?? 84;
    q("height").value = this._config.height ?? 56;

    const cardYamlEl = q("card_yaml");
    if (!cardYamlEl._inited) {
      cardYamlEl._inited = true;
      cardYamlEl.value = this._stringifyYaml(this._config.card || {});
    } else {
      if (!cardYamlEl.matches(":focus")) {
        cardYamlEl.value = this._stringifyYaml(this._config.card || {});
      }
    }

    q("entity").onchange = (e) => {
      const entity = e.target.value;
      this._config = { ...this._config, entity };
      if (this._config.card && !this._config.card.entity) {
        this._config.card = { ...this._config.card, entity };
      }
      this._fireChanged();
    };

    q("tap_action").onchange = (e) => {
      this._config = { ...this._config, tap_action: e.target.value };
      this._fireChanged();
    };

    q("control_entities").oninput = (e) => {
      const list = e.target.value
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      this._config = { ...this._config, control_entities: list };
      this._fireChanged();
    };

    for (const id of ["hold_ms", "sensitivity", "throttle_ms", "icon_zone_width", "height"]) {
      q(id).oninput = (e) => {
        const v = e.target.value === "" ? undefined : Number(e.target.value);
        this._config = { ...this._config, [id]: v };
        this._fireChanged();
      };
    }

    q("card_yaml").oninput = (e) => {
      const parsed = this._parseVerySimpleYaml(e.target.value);
      if (parsed) {
        this._config = { ...this._config, card: parsed };
        this._fireChanged();
      }
    };
  }

  _parseVerySimpleYaml(text) {
    try {
      const lines = text.split("\n");
      const root = {};
      const stack = [{ indent: -1, obj: root }];

      for (const raw of lines) {
        const line = raw.replace(/\t/g, "  ");
        if (!line.trim() || line.trim().startsWith("#")) continue;

        const indent = line.match(/^ */)[0].length;
        const m = line.trim().match(/^([^:]+):(.*)$/);
        if (!m) continue;

        const key = m[1].trim();
        let val = m[2].trim();

        if (val === "") {
          const obj = {};
          while (stack.length && indent <= stack[stack.length - 1].indent) stack.pop();
          stack[stack.length - 1].obj[key] = obj;
          stack.push({ indent, obj });
        } else {
          val = val.replace(/^["']|["']$/g, "");
          const num = Number(val);
          const parsed =
            val === "true"
              ? true
              : val === "false"
              ? false
              : !Number.isNaN(num) && String(num) === val
              ? num
              : val;

          while (stack.length && indent <= stack[stack.length - 1].indent) stack.pop();
          stack[stack.length - 1].obj[key] = parsed;
        }
      }
      return root;
    } catch (_) {
      return null;
    }
  }

  _stringifyYaml(obj, indent = 0) {
    const pad = "  ".repeat(indent);
    let out = "";
    for (const [k, v] of Object.entries(obj || {})) {
      if (v && typeof v === "object" && !Array.isArray(v)) {
        out += `${pad}${k}:\n` + this._stringifyYaml(v, indent + 1);
      } else if (Array.isArray(v)) {
        out += `${pad}${k}:\n`;
        for (const item of v) out += `${pad}  - ${item}\n`;
      } else {
        out += `${pad}${k}: ${String(v)}\n`;
      }
    }
    return out.trimEnd();
  }
}

if (!customElements.get("mushroom-gesture-dimmer-editor")) {
  customElements.define("mushroom-gesture-dimmer-editor", MushroomGestureDimmerEditor);
}

/* =========================
   mushroom-gesture-dimmer.js
   ========================= */

const clamp_mgd = (n, min, max) => Math.min(max, Math.max(min, n));

function hsvToRgb_mgd(h, s, v) {
  h = ((h % 360) + 360) % 360;
  s = clamp_mgd(s, 0, 100) / 100;
  v = clamp_mgd(v, 0, 100) / 100;
  const c = v * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = v - c;
  let r = 0, g = 0, b = 0;
  if (h < 60) [r, g, b] = [c, x, 0];
  else if (h < 120) [r, g, b] = [x, c, 0];
  else if (h < 180) [r, g, b] = [0, c, x];
  else if (h < 240) [r, g, b] = [0, x, c];
  else if (h < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  return [
    Math.round((r + m) * 255),
    Math.round((g + m) * 255),
    Math.round((b + m) * 255),
  ];
}

function kelvinToRgb_mgd(kelvin) {
  let temp = clamp_mgd(kelvin, 1000, 40000) / 100;
  let r, g, b;
  if (temp <= 66) r = 255;
  else {
    r = temp - 60;
    r = 329.698727446 * Math.pow(r, -0.1332047592);
    r = clamp_mgd(r, 0, 255);
  }
  if (temp <= 66) {
    g = temp;
    g = 99.4708025861 * Math.log(g) - 161.1195681661;
    g = clamp_mgd(g, 0, 255);
  } else {
    g = temp - 60;
    g = 288.1221695283 * Math.pow(g, -0.0755148492);
    g = clamp_mgd(g, 0, 255);
  }
  if (temp >= 66) b = 255;
  else if (temp <= 19) b = 0;
  else {
    b = temp - 10;
    b = 138.5177312231 * Math.log(b) - 305.0447927307;
    b = clamp_mgd(b, 0, 255);
  }
  return [Math.round(r), Math.round(g), Math.round(b)];
}

class MushroomGestureDimmer extends HTMLElement {
  static getStubConfig() {
    return {
      type: "custom:mushroom-gesture-dimmer",
      entity: "",
      control_entities: [],
      tap_action: "more-info",
      hold_ms: 160,
      icon_zone_width: 84,
      height: 56,
      sensitivity: 1.1,
      throttle_ms: 300,
      dim_on_only: true,
      bubble: true,
      bubble_blur: true,
      card: {
        type: "custom:mushroom-light-card",
        entity: "",
        name: "Light",
        icon: "mdi:lightbulb",
        fill_container: false,
        use_light_color: true,
        show_brightness_control: false,
        show_color_control: false,
        show_color_temp_control: false,
        collapsible_controls: false,
      },
    };
  }

  static getConfigElement() {
    return document.createElement("mushroom-gesture-dimmer-editor");
  }

  setConfig(config) {
    if (!config?.entity) throw new Error("mushroom-gesture-dimmer: 'entity' is required");
    if (!config?.card) throw new Error("mushroom-gesture-dimmer: 'card' is required");

    this._config = {
      hold_ms: 160,
      sensitivity: 1.1,
      tap_action: "more-info",
      icon_zone_width: 84,
      height: 66,
      radius: 12,
      throttle_ms: 300,
      dim_on_only: true,
      control_entities: null,
      bubble: true,
      bubble_blur: true,
      ...config,
    };

    this._render();
  }

  set hass(hass) {
    this._hass = hass;
    if (this._card) this._card.hass = hass;
    if (this._wrap) this._applyLightColorToVars();
  }

  connectedCallback() {
    this._bindPointerHandlers();
  }
  disconnectedCallback() {
    this._unbindPointerHandlers();
    this._disableGlobalScrollLock();
    this._removeBubble(true);
  }

  async _render() {
    if (!this._root) {
      this._root = this.attachShadow({ mode: "open" });
      this._root.innerHTML = `
        <style>
          :host { 
            display: block;
            box-sizing: border-box;
            --mgd-radius-real: var(--ha-card-border-radius, var(--mgd-radius, 12px));
          }

          .wrap {
            position: relative;
            box-sizing: border-box;
            height: var(--mgd-height, 66px);
            border-radius: var(--mgd-radius-real);
            overflow: visible; 
            transform: translateZ(0);
            will-change: transform, box-shadow;
            transition: transform 140ms ease, box-shadow 250ms ease;
            background: var(--ha-card-background, var(--card-background-color, #fff));
            border-width: var(--ha-card-border-width, 1px);
            border-style: solid;
            border-color: transparent; 
            box-shadow: var(--ha-card-box-shadow, none);
          }

          .wrap::after {
            content: "";
            position: absolute;
            inset: calc(-1 * var(--ha-card-border-width, 1px));
            border-radius: inherit;
            border-width: var(--ha-card-border-width, 1px);
            border-style: solid;
            border-color: var(--ha-card-border-color, var(--divider-color, #e0e0e0));
            z-index: 5;
            pointer-events: none;
            transition: border-color 250ms ease;
          }

          .clip {
            position: absolute;
            top: calc(-1 * var(--ha-card-border-width, 1px));
            bottom: calc(-1 * var(--ha-card-border-width, 1px));
            left: calc(-1 * var(--ha-card-border-width, 1px));
            right: calc(-1 * var(--ha-card-border-width, 1px));
            overflow: hidden;
            border-radius: inherit;
            z-index: 1;
            transform: translateZ(0);
          }

          .wrap.on { box-shadow: 0 1px 6px -1px rgba(var(--mgd-rgb), 0.4); }
          .wrap.on::after { border-color: rgba(var(--mgd-rgb), 0.5); }

          .wrap.dragging {
            box-shadow: 
              0 0 8px 0px rgba(var(--mgd-rgb), 0.6),
              0 0 4px 0px rgba(var(--mgd-rgb), 0.4) !important;
            z-index: 10;
          }
          .wrap.dragging::after { border-color: rgba(var(--mgd-rgb), 1.0) !important; }

          @media (hover: hover) and (pointer: fine) {
            .wrap:hover { transform: translateY(-1px); }
          }
          .wrap.pressing { transform: translateY(0px) scale(0.985); }

          .child {
            position: absolute;
            inset: 0;
            z-index: 2;
            height: 100%;
            width: 100%;
            pointer-events: none;
            transition: opacity 200ms ease;
            border-radius: 0 !important;
            display: flex !important;
            align-items: center !important;
            justify-content: center !important; 
            --ha-card-border-width: 0px;
            --ha-card-box-shadow: none;
            --ha-card-background: transparent;
          }
          .child > * { width: 100%; margin: 0 !important; }
          .wrap.dragging .child { opacity: 0 !important; }

          .fx {
            position: absolute;
            inset: 0;
            opacity: 0;
            pointer-events: none;
            transition: opacity 150ms ease;
            z-index: 1; 
            border-radius: 0 !important;
            background: rgba(20,20,20,0.8);
          }
          .wrap.dragging .fx { opacity: 1; }

          .fill {
            position: absolute;
            inset: 0;
            width: var(--mgd-pos, 0%);
            background: linear-gradient(90deg,
              rgba(var(--mgd-rgb), 0.5),
              rgba(var(--mgd-rgb), 0.2)
            );
            box-shadow: inset -2px 0 10px rgba(var(--mgd-rgb), 0.2);
            border-radius: 0 !important;
          }

          .marker {
            position: absolute;
            top: 0; bottom: 0;
            left: var(--mgd-pos, 0%);
            width: 2px;
            transform: translateX(-1px);
            background: rgba(var(--mgd-rgb), 1.0);
            box-shadow: 0 0 8px rgba(var(--mgd-rgb), 0.7);
          }
        </style>

        <div class="wrap">
          <div class="clip">
            <div class="child"></div>
            <div class="fx">
              <div class="fill"></div>
              <div class="marker"></div>
            </div>
          </div>
        </div>
      `;
      this._wrap = this._root.querySelector(".wrap");
      this._childHost = this._root.querySelector(".child");
      this._fx = this._root.querySelector(".fx");
    }

    this.style.setProperty("--mgd-height", `${this._config.height}px`);
    this.style.setProperty("--mgd-radius", `${this._config.radius}px`);

    const helpers = await (window.loadCardHelpers ? window.loadCardHelpers() : undefined);
    if (!helpers) throw new Error("Could not load Lovelace card helpers");

    this._childHost.innerHTML = "";
    this._card = helpers.createCardElement(this._config.card);
    this._card.hass = this._hass;
    this._childHost.appendChild(this._card);

    this._bindPointerHandlers();
    this._applyLightColorToVars();
  }

  _bindPointerHandlers() {
    if (!this._wrap || this._bound) return;
    this._onPointerDown = (e) => this._handlePointerDown(e);
    this._onPointerMove = (e) => this._handlePointerMove(e);
    this._onPointerUp = (e) => this._handlePointerUp(e);
    this._wrap.addEventListener("pointerdown", this._onPointerDown, {
      capture: true,
      passive: false,
    });
    this._wrap.addEventListener("pointermove", this._onPointerMove, {
      capture: true,
      passive: false,
    });
    this._wrap.addEventListener("pointerup", this._onPointerUp, {
      capture: true,
      passive: false,
    });
    this._wrap.addEventListener("pointercancel", this._onPointerUp, {
      capture: true,
      passive: false,
    });
    this._bound = true;
  }

  _unbindPointerHandlers() {
    if (!this._wrap || !this._bound) return;
    this._wrap.removeEventListener("pointerdown", this._onPointerDown, { capture: true });
    this._wrap.removeEventListener("pointermove", this._onPointerMove, { capture: true });
    this._wrap.removeEventListener("pointerup", this._onPointerUp, { capture: true });
    this._wrap.removeEventListener("pointercancel", this._onPointerUp, { capture: true });
    this._bound = false;
  }

  _getStateObj() {
    return this._hass?.states?.[this._config.entity] || null;
  }

  _getBrightnessRaw() {
    const st = this._getStateObj();
    const b = st?.attributes?.brightness;
    if (typeof b === "number") return b;
    return st?.state === "on" ? 255 : 0;
  }

  _pctFromRaw(raw) {
    return Math.round((clamp_mgd(raw, 0, 255) / 255) * 100);
  }

  _call(service, data) {
    const [domain, svc] = service.split(".");
    return this._hass.callService(domain, svc, data);
  }

  _allTargets() {
    return this._config.control_entities?.length
      ? this._config.control_entities
      : [this._config.entity];
  }

  _entityIdString(list) {
    return (Array.isArray(list) ? list : [list]).join(", ");
  }

  _targetsForDim() {
    const all = this._allTargets();
    if (!this._config.dim_on_only) return all;
    if (!this._hass?.states) return all;
    const onOnly = all.filter((eid) => this._hass.states[eid]?.state === "on");
    return onOnly.length ? onOnly : all;
  }

  _turnOnBrightness(brightness) {
    const targets = this._targetsForDim();
    return this._call("light.turn_on", {
      entity_id: this._entityIdString(targets),
      brightness,
      transition: 0,
    });
  }

  _toggleAllMembers() {
    const all = this._allTargets();
    const anyOn = !!this._hass?.states && all.some((eid) => this._hass.states[eid]?.state === "on");
    if (anyOn) return this._call("light.turn_off", { entity_id: all, transition: 0 });
    return this._call("light.turn_on", { entity_id: all, brightness: 255, transition: 0 });
  }

  _openMoreInfo() {
    this.dispatchEvent(
      new CustomEvent("hass-more-info", {
        bubbles: true,
        composed: true,
        detail: { entityId: this._config.entity },
      })
    );
  }

  _getLightRgb() {
    const st = this._getStateObj();
    const a = st?.attributes || {};
    if (Array.isArray(a.rgb_color) && a.rgb_color.length >= 3) {
      return [a.rgb_color[0], a.rgb_color[1], a.rgb_color[2]];
    }
    if (Array.isArray(a.hs_color) && a.hs_color.length >= 2) {
      const [h, s] = a.hs_color;
      return hsvToRgb_mgd(Number(h) || 0, Number(s) || 0, 100);
    }
    if (typeof a.color_temp === "number") {
      const kelvin = 1000000 / a.color_temp;
      return kelvinToRgb_mgd(kelvin);
    }
    return [255, 255, 255];
  }

  _applyLightColorToVars() {
    if (!this._wrap) return;
    const st = this._getStateObj();
    const isOn = st?.state === "on";
    const [r, g, b] = isOn ? this._getLightRgb() : [255, 255, 255];
    this._wrap.classList.toggle("on", isOn);
    this._wrap.style.setProperty("--mgd-rgb", `${r}, ${g}, ${b}`);
  }

  _setVisual(pct, show) {
    this._wrap.style.setProperty("--mgd-pos", `${clamp_mgd(pct, 0, 100)}%`);
    this._wrap.classList.toggle("dragging", !!show);
  }

  _enableGlobalScrollLock() {
    if (this._scrollLockOn) return;
    this._scrollLockOn = true;
    this._scrollLockFn = (ev) => {
      if (!this._tookOver) return;
      ev.preventDefault();
    };
    window.addEventListener("touchmove", this._scrollLockFn, { passive: false });
  }

  _disableGlobalScrollLock() {
    if (!this._scrollLockOn) return;
    this._scrollLockOn = false;
    window.removeEventListener("touchmove", this._scrollLockFn, { passive: false });
    this._scrollLockFn = null;
  }

  _ensureBubble() {
    if (!this._config.bubble) return;
    if (this._bubbleEl) return;
    const el = document.createElement("div");
    el.style.cssText = `
      position: fixed;
      z-index: 999999;
      left: 0; top: 0;
      transform: translate(-50%, -100%);
      opacity: 0;
      pointer-events: none;
      transition: opacity 140ms ease, transform 140ms ease;
      padding: 10px 12px;
      border-radius: 999px;
      font: 600 14px/1 system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial;
      color: rgba(255,255,255,0.92);
      background: rgba(20,20,20,0.55);
      border: 1px solid rgba(255,255,255,0.10);
      box-shadow: 0 10px 30px rgba(0,0,0,0.35);
      ${this._config.bubble_blur ? "backdrop-filter: blur(10px); -webkit-backdrop-filter: blur(10px);" : ""}
    `;
    document.body.appendChild(el);
    this._bubbleEl = el;
  }

  _positionBubble() {
    if (!this._bubbleEl) return;
    const r = this.getBoundingClientRect();
    this._bubbleEl.style.left = `${r.left + r.width / 2}px`;
    this._bubbleEl.style.top = `${r.top - 8}px`;
  }

  _showBubble(pct) {
    if (!this._config.bubble) return;
    this._ensureBubble();
    this._bubbleEl.textContent = `${pct}%`;
    this._positionBubble();
    requestAnimationFrame(() => {
      this._bubbleEl.style.opacity = "1";
      this._bubbleEl.style.transform = "translate(-50%, -112%)";
    });
  }

  _updateBubble(pct) {
    if (!this._bubbleEl) return;
    this._bubbleEl.textContent = `${pct}%`;
    this._positionBubble();
  }

  _removeBubble(immediate = false) {
    if (!this._bubbleEl) return;
    const el = this._bubbleEl;
    if (immediate) {
      el.remove();
      this._bubbleEl = null;
      return;
    }
    el.style.opacity = "0";
    el.style.transform = "translate(-50%, -100%)";
    clearTimeout(this._bubbleKillTimer);
    this._bubbleKillTimer = setTimeout(() => {
      el.remove();
      if (this._bubbleEl === el) this._bubbleEl = null;
    }, 220);
  }

  _setPressing(on) {
    this._wrap.classList.toggle("pressing", !!on);
  }

  _handlePointerDown(e) {
    if (!this._hass) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;

    this._pointerId = e.pointerId;
    this._downX = e.clientX;
    this._downY = e.clientY;

    const rect = this._wrap.getBoundingClientRect();
    this._downInIconZone = e.clientX - rect.left <= this._config.icon_zone_width;

    this._tookOver = false;
    this._didDimMove = false;
    this._startBrightness = this._getBrightnessRaw();
    this._lastTarget = undefined;
    this._lastSend = 0;

    this._setPressing(true);
    e.preventDefault();
    e.stopPropagation();

    clearTimeout(this._holdTimer);
    this._holdTimer = setTimeout(() => {
      this._tookOver = true;
      try {
        this._wrap.setPointerCapture(this._pointerId);
      } catch (_) {}
      this._enableGlobalScrollLock();
      this._applyLightColorToVars();
      const pct = this._pctFromRaw(this._startBrightness);
      this._setVisual(pct, true);
      this._showBubble(pct);
      e.preventDefault();
      e.stopPropagation();
    }, this._config.hold_ms);
  }

  _handlePointerMove(e) {
    if (!this._hass) return;
    if (e.pointerId !== this._pointerId) return;
    e.preventDefault();
    e.stopPropagation();

    if (!this._tookOver) return;

    const dx = e.clientX - this._downX;
    const dy = e.clientY - this._downY;

    if (!this._didDimMove) {
      if (Math.abs(dx) >= 6 && Math.abs(dx) > Math.abs(dy)) {
        this._didDimMove = true;
      } else {
        return;
      }
    }

    this._applyLightColorToVars();
    const rect = this._wrap.getBoundingClientRect();
    const width = Math.max(120, rect.width);
    const delta = (dx / width) * 255 * this._config.sensitivity;
    const target = clamp_mgd(Math.round(this._startBrightness + delta), 1, 255);

    this._lastTarget = target;
    const pct = this._pctFromRaw(target);
    this._setVisual(pct, true);
    this._updateBubble(pct);

    const now = Date.now();
    if (now - this._lastSend < this._config.throttle_ms) return;
    this._lastSend = now;
    this._turnOnBrightness(target);
  }

  _handlePointerUp(e) {
    if (e.pointerId !== this._pointerId) return;
    clearTimeout(this._holdTimer);

    const armed = this._tookOver;
    const didDim = this._didDimMove;
    this._tookOver = false;
    this._didDimMove = false;

    this._disableGlobalScrollLock();
    this._setPressing(false);

    if (armed && didDim && typeof this._lastTarget === "number") {
      const final = this._lastTarget;
      this._turnOnBrightness(final);
      setTimeout(() => this._turnOnBrightness(final), 150);
    }

    this._setVisual(0, false);
    this._removeBubble(false);

    if (!didDim) {
      if (this._downInIconZone) this._toggleAllMembers();
      else {
        const moved = Math.hypot(e.clientX - this._downX, e.clientY - this._downY);
        if (moved < 14) {
          if (this._config.tap_action === "more-info") this._openMoreInfo();
          else if (this._config.tap_action === "toggle") this._toggleAllMembers();
        }
      }
    }

    this._pointerId = null;
    try {
      this._wrap.releasePointerCapture(e.pointerId);
    } catch (_) {}
  }
}

if (!customElements.get("mushroom-gesture-dimmer")) {
  customElements.define("mushroom-gesture-dimmer", MushroomGestureDimmer);
}

window.customCards = window.customCards || [];
window.customCards.push({
  type: "mushroom-gesture-dimmer",
  name: "Mushroom Gesture Dimmer",
  description: "Hold-and-swipe brightness control over a nested card (e.g. Mushroom Light Card).",
  preview: false,
});

console.info(
  "%cMushroom Gesture Dimmer%c loaded",
  "color: white; background: #03a9f4; padding: 2px 6px; border-radius: 4px;",
  ""
);
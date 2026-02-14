/* src/mushroom-gesture-dimmer-editor.js */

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
    this.dispatchEvent(new CustomEvent("config-changed", {
      detail: { config: this._config },
      bubbles: true,
      composed: true
    }));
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
          <div class="hint">This editor keeps it simple: paste YAML for <code>card:</code>. (If you want, I can upgrade this to a real HA card picker UI.)</div>
        </div>
      `;
    }

    const entitySel = this._root.getElementById("entity");
    const entities = this._entitiesByDomain("light");
    entitySel.innerHTML = `<option value=""></option>` + entities.map(e => `<option value="${e}">${e}</option>`).join("");

    const q = (id) => this._root.getElementById(id);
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
        .map(s => s.trim())
        .filter(Boolean);
      this._config = { ...this._config, control_entities: list };
      this._fireChanged();
    };

    for (const id of ["hold_ms","sensitivity","throttle_ms","icon_zone_width","height"]) {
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
            val === "true" ? true :
            val === "false" ? false :
            !Number.isNaN(num) && String(num) === val ? num :
            val;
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
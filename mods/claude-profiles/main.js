// Claude profiles: start Claude Code on one of several profiles (config folders), and
// choose the profile each space starts on. Opens as a dialog (mod.open, the palette).
// The work is done by `claude-profile` next to this file, a POSIX sh script.
// On open it also writes the profiles into programs.json, so the + menu lists one
// entry per profile and its Claude Code entry starts on the space's default.

import { View, div, image, svg } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { spaces, run, exec, theme, props, closeOverlay, appHome, home, shared, readTextFile, writeTextFile, checking } from "herdr";

const MARK = { ansi6: "#22a99a", ansi3: "#e3814f", ansi4: "#5b8def", ansi5: "#8b7cf6", ansi2: "#3fae6a", ansi1: "#d9649a" };
// icons/p0.svg to p5.svg carry these badge colours, in this order.
const PALETTE = ["ansi5", "ansi4", "ansi6", "ansi3", "ansi2", "ansi1"];
// Our entries in programs.json all start with this.
const PROGRAM_PREFIX = "claude-profile-";

const cli = () => `${appHome()}/mods/claude-profiles/claude-profile`;
const tilde = (p) => (p ? (p.startsWith(home()) ? "~" + p.slice(home().length) : p) : "~/.claude");
// "claude - Change.org" shows as "Change.org"; a bare "claude" stays.
const shortName = (label) => (label.includes(" - ") ? label.slice(label.lastIndexOf(" - ") + 3) : label);
// How a profile reads in the + menu, next to Claude Code, Codex and the rest.
const short = (p) => (p.label.includes(" - ") ? shortName(p.label) : p.id[0].toUpperCase() + p.id.slice(1));
const menuName = (p) => `Claude Code · ${short(p)}`;

function spaceDot(t, space) {
  const c = (shared("space.colors") ?? {})[space.id];
  if (!c) return t.dim;
  return c.startsWith("#") ? c : (MARK[c] ?? t[c] ?? t.dim);
}

export default class ClaudeProfiles extends View {
  init(_props, cx) {
    this.profiles = null;
    this.defaults = {};
    this.at = null;
    this.error = null;
    this.note = null;
    // "new": start a session; "spaces": pick the default of every space.
    this.view = props()?.view === "spaces" ? "spaces" : "new";
    this.srow = 0;
    this.handle = cx.focus_handle();
    this.handle.focus();
    cx.timer.after(400, () => this.handle.focus());
    cx.spawn(async (cx) => {
      await this.load();
      cx.notify();
      if (checking() || !this.profiles?.length) return;
      try { await this.syncPrograms(); }
      catch (e) { this.note = `Couldn't update programs.json: ${e?.message ?? e}`; }
      cx.notify();
    });
  }

  space() { return spaces().find((s) => s.active) ?? null; }
  key(space) { return space ? `app:${space.id}` : null; }

  async load() {
    try {
      const list = await exec(cli(), ["list"]);
      if (list.code !== 0) throw new Error(list.stderr.trim() || `claude-profile list exited ${list.code}`);
      this.profiles = list.stdout.split("\n").filter(Boolean).map((line) => {
        const [id, label, dir, args] = line.split("\t");
        return { id, label: label || id, dir: dir || "", args: args || "" };
      });
      const d = await exec(cli(), ["defaults"]);
      this.defaults = Object.fromEntries(d.stdout.split("\n").filter(Boolean).map((l) => l.split("\t")));
      this.error = null;
    } catch (e) {
      this.profiles = [];
      this.error = String(e?.message ?? e);
    }
  }

  // The profile a new session in this space gets: its own default, the global one, the first.
  resolved(space) {
    const has = (id) => this.profiles.some((p) => p.id === id);
    const own = this.defaults[this.key(space)];
    if (own && has(own)) return own;
    if (has(this.defaults.global)) return this.defaults.global;
    return this.profiles[0]?.id;
  }

  // One programs.json entry per profile, for the + menu; the built-in Claude Code entry
  // starts on the space's default. Other entries in the file are left as they are.
  async syncPrograms() {
    const file = `${appHome()}/programs.json`;
    const before = await readTextFile(file);
    let doc;
    try { doc = before ? JSON.parse(before) : {}; }
    catch { this.note = "programs.json isn't valid JSON, so the + menu wasn't updated."; return; }
    const programs = { ...(doc.programs ?? {}) };
    for (const k of Object.keys(programs)) if (k.startsWith(PROGRAM_PREFIX)) delete programs[k];
    programs.claude = { ...(programs.claude ?? {}), run: [cli(), "run"] };
    this.profiles.forEach((p, i) => {
      programs[PROGRAM_PREFIX + p.id] = {
        name: menuName(p), icon: `mods/claude-profiles/icons/p${i % PALETTE.length}.svg`, tint: false,
        tile: "#1c1d21", color: "#ffffff",
        run: [cli(), "run", p.id],
      };
    });
    const next = JSON.stringify({ ...doc, programs }, null, 2) + "\n";
    if (next !== before) await writeTextFile(file, next, before ?? null);
  }

  async setDefault(key, id, cx) {
    const r = await exec(cli(), ["set", key, id ?? ""]);
    if (r.code !== 0) this.error = r.stderr.trim();
    else if (id) this.defaults[key] = id;
    else delete this.defaults[key];
    cx.notify();
  }

  start(p, where) {
    const space = this.space();
    this.dismiss();
    const argv = [cli(), "run", p.id];
    if (where === "split") run("pane.split", { direction: "right", argv });
    else run("tab.new", { name: shortName(p.label), space: space?.id, argv });
  }

  // Close when shown as a dialog; a tab (the palette's "space defaults") stays.
  dismiss() { if (props()?.overlay) closeOverlay(props().overlay); }

  // Rows of the space defaults view: everywhere else first, then each space on this computer.
  spaceRows() {
    return [{ key: "global", name: "Everywhere else", space: null },
      ...spaces().filter((s) => !s.machine).map((s) => ({ key: this.key(s), name: s.name, space: s }))];
  }

  editProfiles() {
    this.dismiss();
    // `claude-profile where` names the file; the editor gets a starter file if it's missing.
    const script = 'f=$("$0" where | cut -f2 | head -n 1); mkdir -p "$(dirname "$f")"; ' +
      '[ -f "$f" ] || "$0" list | awk -F "\\t" \'BEGIN { print "# id | label | folder (empty: ~/.claude) | extra args" } { print $1 " | " $2 " | " $3 " | " $4 }\' > "$f"; ' +
      'exec ${EDITOR:-vi} "$f"';
    run("tab.new", { name: "Claude profiles", argv: ["sh", "-c", script, cli()] });
  }

  onKey(e, cx) {
    const list = this.profiles ?? [];
    if (!list.length || e.modifiers.control || e.modifiers.platform) return;
    if (e.key === "tab") { this.view = this.view === "new" ? "spaces" : "new"; cx.notify(); return; }
    if (this.view === "spaces") return this.onSpacesKey(e, cx, list);
    const space = this.space();
    const sel = list[this.at];
    const k = e.key;
    if (k === "down" || k === "j") this.at = (this.at + 1) % list.length;
    else if (k === "up" || k === "k") this.at = (this.at - 1 + list.length) % list.length;
    else if (/^[1-9]$/.test(k) && Number(k) <= list.length) return this.start(list[Number(k) - 1], "tab");
    else if (k === "enter") return this.start(sel, e.modifiers.shift || e.modifiers.alt ? "split" : "tab");
    else if (k === "d" && space && !space.machine) {
      const key = this.key(space);
      cx.spawn(async (cx) => this.setDefault(key, this.defaults[key] === sel.id ? null : sel.id, cx));
    } else if (k === "g") cx.spawn(async (cx) => this.setDefault("global", sel.id, cx));
    else return;
    cx.notify();
  }

  // In the spaces view: up and down pick a row, left and right step through its choices.
  onSpacesKey(e, cx, list) {
    const rows = this.spaceRows();
    const k = e.key;
    if (k === "down" || k === "j") this.srow = (this.srow + 1) % rows.length;
    else if (k === "up" || k === "k") this.srow = (this.srow - 1 + rows.length) % rows.length;
    else if (k === "left" || k === "right" || k === "h" || k === "l") {
      const row = rows[this.srow];
      // A space can also follow the global default (null); the global row always names one.
      const choices = [...(row.space ? [null] : []), ...list.map((p) => p.id)];
      const now = choices.indexOf(this.defaults[row.key] ?? (row.space ? null : list[0].id));
      const step = k === "left" || k === "h" ? -1 : 1;
      const next = choices[(now + step + choices.length) % choices.length];
      cx.spawn(async (cx) => this.setDefault(row.key, next, cx));
    } else return;
    cx.notify();
  }

  chip(t, id, text, on, onClick) {
    return div().id(id).px(9).h(24).flex_none().rounded(6).flex().items_center().text_size(11.5)
      .bg(on ? t.accent : t.raised).text_color(on ? t.accent_foreground : t.muted)
      .when(!on, (el) => el.hover((s) => s.bg(t.hover).text_color(t.foreground)))
      .on_click((_e, cx) => onClick(cx)).child(text);
  }

  spacesView(t, list) {
    const rows = this.spaceRows();
    this.srow = Math.min(this.srow, rows.length - 1);
    const globalId = this.defaults.global && list.some((p) => p.id === this.defaults.global) ? this.defaults.global : list[0].id;
    return v_flex().px(5).gap(2).children(rows.map((r, i) => {
      const chosen = this.defaults[r.key] ?? null;
      const set = (id) => (cx) => cx.spawn(async (cx) => this.setDefault(r.key, id, cx));
      const chips = [];
      if (r.space) chips.push(this.chip(t, `c-${i}-auto`, `Default (${short(list.find((p) => p.id === globalId))})`, chosen === null, set(null)));
      list.forEach((p) => chips.push(this.chip(t, `c-${i}-${p.id}`, short(p),
        r.space ? chosen === p.id : globalId === p.id, set(p.id))));
      return h_flex().id(`s-${i}`).min_h(40).px(10).py(6).gap(10).rounded(7).items_center()
        .bg(i === this.srow ? t.selected : "#00000000")
        .child(div().w(7).h(7).rounded(4).flex_none().bg(r.space ? spaceDot(t, r.space) : t.dim))
        .child(div().w(118).flex_none().truncate().text_size(12.5)
          .text_color(r.space ? t.foreground : t.muted).child(r.name))
        .child(h_flex().flex_1().flex_wrap().gap(5).children(chips));
    }));
  }

  pill(t, text, color) {
    return div().px(7).h(18).flex_none().rounded(9).items_center().flex().text_size(10.5)
      .border(1).border_color(color).text_color(color).child(text);
  }

  row(t, p, i, space) {
    const selected = i === this.at;
    const key = this.key(space);
    const isSpace = this.defaults[key] === p.id;
    const isGlobal = this.defaults.global === p.id;
    const local = space && !space.machine;
    const star = h_flex().id(`pin-${p.id}`).w(26).h(26).flex_none().rounded(6).items_center().justify_center()
      .text_size(14).text_color(isSpace ? t.accent : t.dim)
      .hover((s) => s.bg(t.hover).text_color(isSpace ? t.accent : t.foreground))
      .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
      .on_click((_e, cx) => {
        cx.stop_propagation();
        cx.spawn(async (cx) => this.setDefault(key, isSpace ? null : p.id, cx));
      })
      .child(isSpace ? "★" : "☆");
    return h_flex().id(`p-${p.id}`).h(44).px(10).gap(12).rounded(7).items_center().flex_none()
      .bg(selected ? t.selected : "#00000000").hover((s) => s.bg(selected ? t.selected : t.hover))
      .on_click(() => this.start(p, "tab"))
      .child(image(`mods/claude-profiles/icons/p${i % PALETTE.length}.svg`).size(22).flex_none())
      .child(v_flex().flex_1().min_w(0).gap(2)
        .child(h_flex().gap(7).items_center()
          .child(div().truncate().text_size(13).text_color(t.foreground).child(menuName(p)))
          .when(isSpace, (el) => el.child(this.pill(t, "this space", t.accent)))
          .when(isGlobal && !isSpace, (el) => el.child(this.pill(t, "default", t.dim))))
        .child(div().truncate().text_size(11).text_color(t.dim).child(tilde(p.dir))))
      .child(div().w(14).flex_none().text_size(11).text_color(t.dim).child(i < 9 ? String(i + 1) : ""))
      .when(local, (el) => el.child(star));
  }

  tabButton(t, view, text) {
    const on = this.view === view;
    return div().id(`view-${view}`).px(8).h(24).rounded(6).flex().items_center()
      .text_size(13).text_color(on ? t.foreground : t.dim).when(on, (el) => el.bg(t.raised).font_semibold())
      .when(!on, (el) => el.hover((s) => s.text_color(t.foreground)))
      .on_click((_e, cx) => { this.view = view; cx.notify(); }).child(text);
  }

  render() {
    const t = theme();
    const space = this.space();
    const list = this.profiles ?? [];
    if (this.at === null && list.length) this.at = Math.max(0, list.findIndex((p) => p.id === this.resolved(space)));
    const current = list.find((p) => p.id === this.resolved(space));

    const header = h_flex().px(14).pt(14).pb(10).gap(10).items_center().flex_none()
      .child(image("icons/claude.svg").size(20).flex_none())
      .child(v_flex().flex_1().min_w(0).gap(2)
        .child(h_flex().gap(4).items_center()
          .child(this.tabButton(t, "new", "New session"))
          .child(this.tabButton(t, "spaces", "Space defaults")))
        .child(h_flex().gap(6).items_center().text_size(11.5).text_color(t.dim)
          .when(Boolean(space), (el) => el
            .child(div().w(7).h(7).rounded(4).flex_none().bg(spaceDot(t, space)))
            .child(div().truncate().child(space.name))
            .when(Boolean(current), (el) => el.child(div().child("·")).child(div().truncate().child(`starts on ${menuName(current).slice("Claude Code · ".length)}`))))));

    const body = this.profiles === null
      ? div().px(14).py(16).text_size(12).text_color(t.dim).child("Reading profiles…")
      : list.length === 0
        ? v_flex().px(14).py(12).gap(6).text_size(12).text_color(t.dim)
          .child(div().text_color(t.blocked).child("No profiles found"))
          .child(div().child(this.error ?? "Make a folder such as ~/.claude-profiles/work/.claude, or edit the profiles file."))
        : this.view === "spaces" ? this.spacesView(t, list)
          : v_flex().px(5).gap(2).children(list.map((p, i) => this.row(t, p, i, space)));

    const hint = (k, what) => h_flex().gap(4).items_center()
      .child(div().px(5).h(17).rounded(4).bg(t.raised).text_color(t.muted).text_size(10.5).flex().items_center().child(k))
      .child(div().text_color(t.dim).child(what));
    const footer = v_flex().flex_none().mt(6)
      .child(div().h(1).mx(5).bg(t.border))
      .when(Boolean(this.note || (this.error && list.length)), (el) => el.child(
        div().px(14).pt(8).text_size(11).text_color(t.blocked).child(this.note ?? this.error)))
      .when(Boolean(space?.machine), (el) => el.child(
        div().px(14).pt(8).text_size(11).text_color(t.dim).child("Space defaults are for spaces on this computer.")))
      .child(h_flex().px(14).py(10).gap(12).items_center().text_size(11)
        .when(this.view === "new", (el) => el
          .child(hint("↵", "new tab"))
          .child(hint("⇧↵", "split"))
          .when(Boolean(space && !space.machine), (el) => el.child(hint("D", "space default"))))
        .when(this.view === "spaces", (el) => el
          .child(hint("↑↓", "space"))
          .child(hint("←→", "profile")))
        .child(hint("⇥", this.view === "new" ? "defaults" : "new session"))
        .child(div().flex_1())
        .child(div().id("edit").px(7).h(22).rounded(5).flex().items_center().text_color(t.muted)
          .hover((s) => s.bg(t.hover).text_color(t.foreground))
          .on_click(() => this.editProfiles()).child("Edit profiles")));

    return v_flex().id("claude-profiles").size_full().bg(t.popover).text_size(12.8)
      .track_focus(this.handle).on_key_down((e, cx) => this.onKey(e, cx))
      .child(header)
      .child(v_flex().flex_1().min_h(0).overflow_y_scrollbar().child(body))
      .child(footer);
  }
}

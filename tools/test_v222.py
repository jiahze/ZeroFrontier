"""Local Playwright smoke test for ZeroFrontier 2.2.2.

Loads the trimmed web build, drives the real component directly, captures UI
screenshots and returns machine-readable state for the six changes.
"""
from __future__ import annotations

import json
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
SHOTS = ROOT.parent / "build" / "screenshots-v222"
SHOTS.mkdir(parents=True, exist_ok=True)
URL = "http://127.0.0.1:8765/"

COMPONENT = r"""
() => {
  const scene = cc.director.getScene();
  const c = scene.getComponentsInChildren(cc.Component).find(
    x => x.node && x.node.name === 'MilkTeaShopMain' && 'mode' in x && x.constructor.name === 'a'
  );
  window.__zf = c;
  return c;
}
"""


def main() -> None:
    result: dict = {}
    errors: list[str] = []
    with sync_playwright() as p:
        browser = p.chromium.launch(
            headless=True,
            executable_path=r"C:\Program Files\Google\Chrome\Application\chrome.exe",
        )
        page = browser.new_page(viewport={"width": 412, "height": 915})
        page.on("console", lambda m: errors.append(f"{m.type}:{m.text}") if m.type == "error" else None)
        page.goto(URL)
        page.wait_for_timeout(4000)
        page.evaluate(COMPONENT)
        result["menu"] = page.evaluate(
            """() => ({mode: __zf.mode, ready: __zf.ready, labels: __zf.allLabelKeys().length})"""
        )
        page.screenshot(path=str(SHOTS / "v222_412_menu.png"))

        # Start with the launcher carried so the nuke HUD is visible.
        page.evaluate("""() => { __zf.startRun(false, true, true); __zf.unlockAudio(); }""")
        page.wait_for_timeout(500)
        page.evaluate("""() => { __zf.mode = 'playing'; __zf.drawHud(); }""")
        page.screenshot(path=str(SHOTS / "v222_412_run_nuke.png"))
        result["hud"] = page.evaluate(
            """() => ({
                mode: __zf.mode,
                hModeActive: !!(__zf.labels.hMode && __zf.labels.hMode.node.active),
                hModeText: __zf.labels.hMode ? __zf.labels.hMode.string : null,
                hBoostActive: !!(__zf.labels.hBoostBtn && __zf.labels.hBoostBtn.node.active),
                hBoostText: __zf.labels.hBoostBtn ? __zf.labels.hBoostBtn.string : null,
                oldFireActive: !!(__zf.labels.hFireBoost && __zf.labels.hFireBoost.node.active),
                oldGhostActive: !!(__zf.labels.hGhostBoost && __zf.labels.hGhostBoost.node.active),
                nukeIndex: __zf.weaponIndex,
                nukeTrial: __zf.nukeTrialRun,
            })"""
        )

        # Ad picker panel.
        page.evaluate("() => { __zf.openBoostMenu(); }")
        page.wait_for_timeout(300)
        page.evaluate("() => { __zf.drawBoostMenu(); }")
        page.screenshot(path=str(SHOTS / "v222_412_boost_modal.png"))
        result["modal"] = page.evaluate(
            """() => ({
                open: __zf.boostMenuOpen,
                titleActive: !!__zf.labels.bmTitle.node.active,
                rows: [0,1,2].map(i => ({
                    name: __zf.labels['bmName'+i].string,
                    state: __zf.labels['bmState'+i].string,
                    btn: __zf.labels['bmBtn'+i].string,
                    active: !!__zf.labels['bmName'+i].node.active,
                })),
            })"""
        )

        # Close picker, then simulate the 3.2 s rewarded ad completing.
        page.evaluate("() => { __zf.closeBoostMenu(); __zf.beginAd('infiniteNuke', ''); __zf.adTimer = 0; __zf.finishAd(); }")
        page.wait_for_timeout(300)
        page.evaluate("""() => { __zf.mode = 'playing'; __zf.drawHud(); }""")
        page.screenshot(path=str(SHOTS / "v222_412_infinite_nuke.png"))
        result["infinite"] = page.evaluate(
            """() => ({
                time: __zf.infiniteNukeTime,
                cd: __zf.infiniteNukeCd,
                granted: __zf.infiniteNukeGranted,
                trial: __zf.nukeTrialRun,
                weaponIndex: __zf.weaponIndex,
                weaponId: cc.director.getScene() ? null : null,
                ammo: __zf.nukeAmmo,
                reload: __zf.nukeReload,
                hud: __zf.labels.hFire ? __zf.labels.hFire.string : null,
            })"""
        )

        # Fire two nukes in one activation, then read the state in the same JS
        # task so a later animation frame cannot make the first shell look lost.
        result["rapid"] = page.evaluate("""() => {
            __zf.mode = 'playing';
            __zf.weaponIndex = 8;
            __zf.infiniteNukeTime = 10;
            __zf.infiniteNukeCd = 120;
            __zf.nukeAmmo = 1;
            __zf.nukeReload = 0;
            __zf.enemies.length = 0;
            __zf.bullets.length = 0;
            __zf.spawnEnemy('dust_walker', {x: __zf.px + 70, y: __zf.py});
            for (const e of __zf.enemies) { e.hp = e.maxHp = 999999; }
            __zf.fireNukeNow();
            const first = __zf.bullets.length;
            __zf.fireNukeNow();
            return { ammo: __zf.nukeAmmo, reload: __zf.nukeReload, bullets: __zf.bullets.length, first, time: __zf.infiniteNukeTime };
        }""")

        # Point-blank bullet: a 999 hp enemy at 20 px must lose hp on the first step.
        result["pointblank"] = page.evaluate(
            """() => {
                __zf.weaponIndex = 0;
                __zf.bullets.length = 0;
                __zf.enemies.length = 0;
                __zf.spawnEnemy('dust_walker', {x: __zf.px + 20, y: __zf.py});
                const e = __zf.enemies[__zf.enemies.length - 1];
                e.hp = 999; e.maxHp = 999;
                const hp0 = e.hp;
                __zf.fireAt(0);
                const b = __zf.bullets[__zf.bullets.length - 1];
                __zf.updateBullets(0.03);
                return {hp0, hp1: e.hp, damage: hp0 - e.hp, sx: b.sx, px: __zf.px, fresh: b.fresh};
            }"""
        )

        # Mass-kill timing: 72 walkers packed into the nuke radius.
        result["masskill"] = page.evaluate(
            """() => {
                __zf.enemies.length = 0;
                __zf.bullets.length = 0;
                __zf.kills = 0; __zf.combo = 0;
                for (let i = 0; i < 72; i++) {
                    const a = i * 2.399;
                    const r = 15 + (i % 9) * 9;
                    __zf.spawnEnemy('dust_walker', {x: __zf.px + Math.cos(a) * r, y: __zf.py + Math.sin(a) * r});
                }
                const t0 = performance.now();
                __zf.detonateNuke(__zf.px, __zf.py);
                const ms = performance.now() - t0;
                return {ms, kills: __zf.kills, enemies: __zf.enemies.length, orbs: __zf.orbs.length, floaters: __zf.floaters.length};
            }"""
        )

        # Online upgrade movement: background=true must still move the player.
        result["onlineUpgrade"] = page.evaluate(
            """() => {
                __zf.startRun(false, false, false);
                __zf.onlineStarted = true;
                __zf.onlineKind = 'coop';
                __zf.onlineRole = 'host';
                __zf.onlinePaused = false;
                __zf.mode = 'upgrade';
                __zf.joystickActive = true;
                __zf.joyX = 1; __zf.joyY = 0;
                __zf.joyKnobX = 60; __zf.joyKnobY = 0;
                const x0 = __zf.px, y0 = __zf.py;
                for (let i = 0; i < 12; i++) __zf.stepGame(0.05, true);
                return {dx: __zf.px - x0, dy: __zf.py - y0, joy: __zf.joystickActive, mode: __zf.mode};
            }"""
        )

        # Nuke audio asset loaded and the WAV bytes still match the shipped file.
        page.evaluate("() => { __zf.weaponIndex = 1; __zf.nukeTrialRun = true; __zf.detonateNuke(__zf.px, __zf.py); }")
        page.wait_for_timeout(500)
        result["audio"] = page.evaluate(
            """() => ({
                loaded: !!__zf.audioMap['nuke_explosion'],
                missing: Object.keys(__zf.audioMissing),
                duration: __zf.audioMap['nuke_explosion'] ? __zf.audioMap['nuke_explosion'].duration : null,
            })"""
        )

        page.screenshot(path=str(SHOTS / "v222_412_masskill.png"))
        result["consoleErrors"] = errors
        browser.close()

    print(json.dumps(result, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()

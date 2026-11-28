from playwright.sync_api import sync_playwright

JS = r'''
() => {
  const scene = cc.director.getScene();
  const comps = scene.getComponentsInChildren(cc.Component);
  let c = null;
  for (const x of comps) { if ('mode' in x && 'onlineStarted' in x) { c = x; break; } }
  if (!c) return {error:'component not found'};
  window.__zf = c;
  c.startRun(true, false, false);
  c.mode = 'playing';
  const nuke = 8, pistol = 0;
  const reset = () => {
    c.infiniteNukeTime = 0; c.infiniteNukeCd = 0;
    c.infiniteNukeGranted = false; c.infiniteNukePrevWeapon = -1; c.infiniteNukeTrialBefore = false;
    c.nukeTrialRun = false; c.nukeAmmo = 1; c.nukeReload = 0;
    c.weaponIndex = pistol;
  };
  // A: owned nuke should survive the ad
  reset(); c.weaponIndex = nuke; c.nukeTrialRun = false; c.nukeAmmo = 1;
  c.activateInfiniteNuke();
  const ownedActive = {prev:c.infiniteNukePrevWeapon, trial:c.nukeTrialRun, granted:c.infiniteNukeGranted, weapon:c.weaponIndex, ammo:c.nukeAmmo};
  c.revokeInfiniteNuke();
  const ownedAfter = {prev:c.infiniteNukePrevWeapon, trial:c.nukeTrialRun, granted:c.infiniteNukeGranted, weapon:c.weaponIndex, ammo:c.nukeAmmo, reload:c.nukeReload};
  // B: pistol -> temporary nuke -> restore pistol
  reset();
  c.activateInfiniteNuke();
  const tempActive = {prev:c.infiniteNukePrevWeapon, trial:c.nukeTrialRun, granted:c.infiniteNukeGranted, weapon:c.weaponIndex, ammo:c.nukeAmmo};
  c.revokeInfiniteNuke();
  const tempAfter = {prev:c.infiniteNukePrevWeapon, trial:c.nukeTrialRun, granted:c.infiniteNukeGranted, weapon:c.weaponIndex, ammo:c.nukeAmmo};
  // C: existing trial nuke should remain trial after the ad
  reset(); c.weaponIndex = nuke; c.nukeTrialRun = true; c.nukeAmmo = 1;
  c.activateInfiniteNuke();
  c.revokeInfiniteNuke();
  const trialKeep = {prev:c.infiniteNukePrevWeapon, trial:c.nukeTrialRun, weapon:c.weaponIndex, ammo:c.nukeAmmo};
  return {ownedActive, ownedAfter, tempActive, tempAfter, trialKeep};
}
'''

with sync_playwright() as p:
    b = p.chromium.launch(headless=True, executable_path=r"C:\Program Files\Google\Chrome\Application\chrome.exe")
    page = b.new_page(viewport={"width": 412, "height": 915})
    page.goto("http://127.0.0.1:8765/")
    page.wait_for_function("() => typeof cc === 'object' && cc.director && cc.director.getScene() && cc.director.getScene().getComponentsInChildren(cc.Component).some(x => 'mode' in x)", timeout=30000)
    print(page.evaluate(JS))
    b.close()

from playwright.sync_api import sync_playwright

BASE = "http://127.0.0.1:8769/"
FIND = r'''
  const scene=cc.director.getScene(); let c=null;
  for (const x of scene.getComponentsInChildren(cc.Component)) { if ('mode' in x && 'trialRemaining' in x && 'armoryItems' in x) { c=x; break; } }
'''
SETUP = r'''() => {
  const scene=cc.director.getScene(); let c=null;
  for (const x of scene.getComponentsInChildren(cc.Component)) { if ('mode' in x && 'trialRemaining' in x && 'armoryItems' in x) { c=x; break; } }
  c.save.coins=5000;
  c.save.ownedChars=['ranger'];
  c.save.ownedMaps=['wasteland'];
  c.save.ownedWeapons=['pistol'];
  c.save.ownedSkins=[];
  c.save.trialUntil=Date.now()+300000;
  c.charId='ranger'; c.mapId='wasteland'; c.weaponIndex=0;
  c.mode='menu';
  return {coins:c.save.coins, trial:c.hasTrial()};
}'''

TEST = r'''() => {
  const scene=cc.director.getScene(); let c=null;
  for (const x of scene.getComponentsInChildren(cc.Component)) { if ('mode' in x && 'trialRemaining' in x && 'armoryItems' in x) { c=x; break; } }
  const coins0=c.save.coins;
  c.armoryTab='map'; c.armoryPage=0; c.refreshArmory();
  const mapItem=c.armoryItems().find(x=>x.id==='industrial');
  c.armoryTab='char'; c.armoryPage=0; c.refreshArmory();
  const charItem=c.armoryItems().find(x=>x.id==='medic');
  const out={};
  // 1. During trial every coin-purchase entry point must be blocked.
  c.buyMap('industrial');
  out.buyMap={coins:c.save.coins, owned:c.save.ownedMaps.includes('industrial')};
  c.buyChar('medic');
  out.buyChar={coins:c.save.coins, owned:c.save.ownedChars.includes('medic')};
  c.buyWeapon(1);
  out.buyWeapon={coins:c.save.coins, owned:c.save.ownedWeapons.includes('rifle')};
  // 2. Trial item itself remains usable without spending.
  c.armoryAction(mapItem);
  out.trialUse={coins:c.save.coins, map:c.mapId, action:mapItem.action, trial:!!mapItem.trial};
  // 3. Stale "试用" label after expiry must not silently buy.
  c.openArmory('char');
  const detailItem=c.armoryItems().find(x=>x.id==='medic');
  c.openArmoryDetail(detailItem);
  c.drawArmoryDetail();
  const detailNote=c.labels.aDNote ? c.labels.aDNote.string : '';
  const staleTrial=!!c.armoryDetail.trial;
  c.save.trialUntil=0;
  const beforeStale=c.save.coins;
  c.armoryAction(c.armoryDetail);
  out.staleTrial={coinsBefore:beforeStale, coinsAfter:c.save.coins, owned:c.save.ownedChars.includes('medic'), trialFlag:staleTrial, toast:c.toastText, note:detailNote};
  // 4. After trial, a deliberate purchase must still work.
  c.buyMap('industrial');
  out.afterTrial={coins:c.save.coins, owned:c.save.ownedMaps.includes('industrial'), map:c.mapId};
  // 5. Armory hint must say trial does not consume coins.
  c.save.trialUntil=Date.now()+300000;
  c.armoryTab='map'; c.armoryPage=0; c.refreshArmory();
  out.hint=c.labels.aHint ? c.labels.aHint.string : '';
  out.startCoins=coins0;
  return out;
}'''

with sync_playwright() as p:
    b = p.chromium.launch(headless=True, executable_path=r"C:\Program Files\Google\Chrome\Application\chrome.exe")
    page = b.new_page(viewport={"width": 1080, "height": 1920})
    page.goto(BASE)
    page.wait_for_function("() => typeof cc === 'object' && cc.director && cc.director.getScene() && cc.director.getScene().getComponentsInChildren(cc.Component).some(x => 'mode' in x && 'trialRemaining' in x)", timeout=30000)
    print("setup", page.evaluate(SETUP))
    print("result", page.evaluate(TEST))
    b.close()


from playwright.sync_api import sync_playwright

BASE = "http://127.0.0.1:8769/"
JS = r'''() => {
  const scene=cc.director.getScene(); let c=null;
  for (const x of scene.getComponentsInChildren(cc.Component)) { if ('mode' in x && 'onlineStarted' in x) { c=x; break; } }
  c.onlineKind='coop'; c.beginOnlineRun('host');
  c.onlineConnected=true; c.onlineRemoteHp=c.maxHp; c.onlineRemoteReady=true;
  c.setOnlineRemoteTarget(90,0,Math.PI);
  c.enemies.length=0; c.enemyBullets.length=0; c.spawnTimer=999;
  const spots=[[250,0],[330,40],[300,-120],[390,100],[210,150],[360,-170],[280,220],[180,-220]];
  for (const s of spots) c.spawnEnemy('mech_welder',{x:s[0],y:s[1]});
  for (const e of c.enemies) { e.hp=e.maxHp=99999; e.attack=0; }
  const snaps=[]; let maxEb=0, withEb=0;
  c.onlineManager={sendCustomMessage:(arg)=>{ try { const m=JSON.parse(arg.data.msg); if(m.t==='snap') snaps.push(m); } catch(e){} }};
  for (let i=0;i<240;i++) {
    c.update(0.05);
    const s=c.buildOnlineSnapshot();
    const n=typeof s.eb==='string'?s.eb.split(';').filter(Boolean).length:0;
    maxEb=Math.max(maxEb,n); if(n>0) withEb++;
  }
  const last=snaps[snaps.length-1]||null;
  const eb=last&&typeof last.eb==='string'?last.eb.split(';').filter(Boolean):[];
  return {snaps:snaps.length, withEb, maxEb, lastEb:eb.length, lastBytes:last?JSON.stringify(last).length:0, hostBullets:c.enemyBullets.length, hostCamX:c.camX};
}'''
with sync_playwright() as p:
    b=p.chromium.launch(headless=True, executable_path=r"C:\Program Files\Google\Chrome\Application\chrome.exe")
    page=b.new_page(viewport={"width":412,"height":915})
    page.goto(BASE)
    page.wait_for_function("() => typeof cc === 'object' && cc.director && cc.director.getScene() && cc.director.getScene().getComponentsInChildren(cc.Component).some(x => 'mode' in x && x.mode === 'menu')",timeout=30000)
    print(page.evaluate(JS))
    b.close()

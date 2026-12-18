import { expect,test } from '@playwright/test'

test('public menu is deathmatch-only and two real players can score and respawn',async({browser,baseURL},info)=>{
 test.setTimeout(160000)
 const contexts=await Promise.all([browser.newContext({baseURL,viewport:{width:640,height:400}}),browser.newContext({baseURL,viewport:{width:640,height:400}})])
 try{
  await Promise.all(contexts.map(c=>c.addInitScript(()=>Object.defineProperty(HTMLElement.prototype,'requestPointerLock',{value:undefined,configurable:true}))))
  const [host,guest]=await Promise.all(contexts.map(c=>c.newPage()))
  const ws=new Set()
  for(const p of [host,guest])p.on('websocket',s=>{if(s.url().includes('transport=websocket'))ws.add(p)})
  await Promise.all([host.goto('/'),guest.goto('/')])
  await expect(host.getByText('Private free-for-all', {exact:false})).toBeVisible()
  await expect(host.getByRole('button',{name:'Solo survival'})).toBeHidden()
  await expect(host.getByRole('button',{name:'Enter training yard'})).toBeHidden()
  await host.getByLabel('Nickname').fill('Host')
  await host.getByRole('button',{name:'Create room'}).click()
  await expect(host.locator('#room-title')).toHaveText(/Room [A-F0-9]{10}/)
  await host.getByRole('button',{name:'Ready',exact:true}).click()
  await expect(host.getByRole('button',{name:'Start match'})).toBeDisabled()
  await guest.getByLabel('Nickname').fill('Guest')
  await guest.getByLabel('Room code').fill((await host.locator('#room-title').getAttribute('data-code'))!)
  await guest.getByRole('button',{name:'Join room'}).click()
  await expect(guest.getByLabel('Mode',{exact:true})).toBeHidden()
  await guest.getByRole('button',{name:'Ready',exact:true}).click()
  await host.getByRole('button',{name:'Start match'}).click()
  await guest.getByRole('button',{name:'Enter match'}).click()
  await host.getByRole('button',{name:'Enter match'}).click()
  await expect(host.locator('#match-mode')).toHaveText('Foundry Annex')
  await expect(host.locator('#dm-status')).toContainText('FIRST TO 10')
  await expect(host.locator('#wave-status')).toBeEmpty()
  await expect(host.getByRole('table',{name:'Scoreboard'})).toBeVisible()
  await expect(host.locator('#dm-spawn')).toBeHidden({timeout:10000})
  await host.bringToFront()
  await host.mouse.move(320,200)
  await host.mouse.down()
  try{
   const hostScore=host.getByRole('row',{name:/Host/})
   await expect(hostScore.getByRole('cell').nth(1)).toHaveText('1',{timeout:20000})
  }finally{await host.mouse.up()}
  const guestRow=guest.getByRole('row',{name:/Guest/})
  await expect(guestRow.getByRole('cell').nth(2)).toHaveText('1')
  // The victim is respawned by the server, with fresh gear and its point
  // history preserved. No test writes to the game state.
  await expect(guest.locator('#gear-status .health')).toHaveText(/HP 100/,{timeout:15000})
  await expect(guestRow.getByRole('cell').nth(2)).toHaveText('1')
  expect(ws.size).toBe(2)
  try{
   await host.setViewportSize({width:960,height:540})
   const path=info.outputPath('training-annex-deathmatch.png')
   await host.screenshot({path,timeout:12000})
   await info.attach('Foundry Annex deathmatch',{path,contentType:'image/png'})
  }catch(e){console.warn('Deathmatch capture unavailable:',String(e))}
 }finally{await Promise.all(contexts.map(c=>c.close()))}
})

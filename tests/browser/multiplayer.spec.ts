import { expect, test, type Page, type TestInfo } from '@playwright/test'

const gearStatus=(page:Page)=>page.locator('#gear-status')

async function switchEquipment(page:Page,key:string,active:string) {
 await page.bringToFront()
 await page.getByRole('button',{name:'Enter match',exact:true}).click()
 // Follow a discrete equip action with ordinary movement input.
 await page.keyboard.press(key)
 await page.keyboard.press('w')
 await expect(gearStatus(page)).toHaveAttribute('data-active',active,{timeout:15000})
}

async function attachOnFailure(page:Page|undefined,testInfo:TestInfo){
 if(!page||page.isClosed())return
 const path=testInfo.outputPath('multiplayer-failure.png')
 try{
  await page.screenshot({path,timeout:5000})
  await testInfo.attach('multiplayer-failure',{path,contentType:'image/png'})
 }catch(error){
  // Retain the original assertion if screenshot capture also fails.
  console.warn('Could not capture multiplayer failure screenshot:',error)
 }
}

async function fireAndReload(page:Page,capacity:number){
 const gear=gearStatus(page)
 await expect(gear).toHaveAttribute('data-ammo',String(capacity))
 await page.mouse.move(320,200)
 await page.mouse.down()
 try{
  await expect.poll(async()=>Number(await gear.getAttribute('data-ammo')),{timeout:15000}).toBeLessThan(capacity)
 }finally{await page.mouse.up()}
 await page.keyboard.down('r')
 try{
  await expect(gear).toContainText('RELOADING',{timeout:10000})
 }finally{await page.keyboard.up('r')}
 await expect(gear).toHaveAttribute('data-ammo',String(capacity),{timeout:15000})
}
test('two browser sessions move over WebSocket and recover private equipment after reconnect', async ({ browser, baseURL },testInfo) => {
 const hostCtx=await browser.newContext({baseURL,viewport:{width:640,height:400}})
 const guestCtx=await browser.newContext({baseURL,viewport:{width:640,height:400}})
 let inspectedPage:Page|undefined
 try{
 const host=await hostCtx.newPage(),guest=await guestCtx.newPage()
 inspectedPage=host
 const wire=[false,false]
 host.on('websocket',ws=>{if(ws.url().includes('transport=websocket'))wire[0]=true})
 guest.on('websocket',ws=>{if(ws.url().includes('transport=websocket'))wire[1]=true})
 await Promise.all([host.goto('/?legacy=1'),guest.goto('/?legacy=1')])
 await host.getByLabel('Nickname').fill('Host')
 await host.getByRole('button',{name:'Create room'}).click()
 const title=host.locator('#room-title')
 await expect(title).toHaveText(/Room [A-F0-9]{10}/)
 const code=await title.getAttribute('data-code')
 await guest.getByLabel('Nickname').fill('Scout')
 await guest.getByLabel('Room code').fill(code!)
 await guest.getByRole('button',{name:'Join room'}).click()
 await expect(host.locator('#room-players')).toContainText('Scout')
 await Promise.all([host.getByRole('button',{name:'Ready',exact:true}).click(),guest.getByRole('button',{name:'Ready',exact:true}).click()])
 await host.getByRole('button',{name:'Start match'}).click()
 await expect(guest.getByRole('button',{name:'Enter match'})).toBeEnabled({timeout:20000})
 const peerData=guest.locator('#viewport')
 const remoteZ=async()=>Number(Object.values(JSON.parse((await peerData.getAttribute('data-peers'))??'{}'))[0]??NaN)
 await expect.poll(remoteZ,{timeout:10000}).toBeCloseTo(13,0)
 await switchEquipment(host,'Digit4','shotgun')
 await fireAndReload(host,5)
 await host.keyboard.down('w')
 try {await expect.poll(remoteZ,{timeout:20000}).toBeLessThan(12.45)}
 finally {await host.keyboard.up('w')}
 expect(wire).toEqual([true,true])
 await expect(gearStatus(guest)).toHaveAttribute('data-active','pistol')
 await expect(gearStatus(guest)).toHaveAttribute('data-ammo','12')
 inspectedPage=guest
 await switchEquipment(guest,'Digit2','rifle')
 await guest.reload()
 await expect(guest.getByRole('button',{name:'Enter match'})).toBeEnabled({timeout:20000})
 await expect(guest.locator('#room-title')).toHaveAttribute('data-code',code!)
 await expect(guest.locator('#room-players')).toContainText('Scout')
 await expect(gearStatus(guest)).toHaveAttribute('data-active','rifle',{timeout:15000})
 await expect(gearStatus(guest)).toHaveAttribute('data-ammo','24')
 await expect(gearStatus(host)).toHaveAttribute('data-active','shotgun')
 }catch(error){
  await attachOnFailure(inspectedPage,testInfo)
  throw error
 }finally{await Promise.all([hostCtx.close(),guestCtx.close()])}
})
test('four connected browser sessions share one room and retain distinct equipment',async({browser,baseURL},testInfo)=>{
 // Software rendering four independent scenes makes the setup slower than a two-player match.
 test.setTimeout(150000)
 const contexts=await Promise.all(Array.from({length:4},()=>browser.newContext({baseURL,viewport:{width:480,height:380}})))
 let inspectedPage:Page|undefined
 try{
 const pages=await Promise.all(contexts.map(c=>c.newPage()))
 inspectedPage=pages[0]
 const webSockets=new Set<Page>()
 for(const page of pages)page.on('websocket',ws=>{if(ws.url().includes('transport=websocket'))webSockets.add(page)})
 await Promise.all(pages.map(p=>p.goto('/?legacy=1')))
 const [host,...friends]=pages
 await host.getByLabel('Nickname').fill('Host')
 await host.getByRole('button',{name:'Create room'}).click()
 await expect(host.locator('#room-title')).toHaveText(/Room [A-F0-9]{10}/)
 const code=(await host.locator('#room-title').getAttribute('data-code'))!
 await Promise.all(friends.map(async(p,i)=>{
  await p.getByLabel('Nickname').fill('Friend '+(i+1))
  await p.getByLabel('Room code').fill(code)
  await p.getByRole('button',{name:'Join room'}).click()
 }))
 await expect(host.locator('#room-players li')).toHaveCount(4,{timeout:15000})
 for(const p of pages)await p.getByRole('button',{name:'Ready',exact:true}).click()
 await host.getByRole('button',{name:'Start match'}).click()
 for(const p of pages)await expect.poll(async()=>Object.keys(JSON.parse(await p.locator('#viewport').getAttribute('data-peers')??'{}')).length,{timeout:20000}).toBe(3)
 expect(webSockets.size).toBe(4)
 const expectedGear=['rifle','smg','shotgun','marksman']
 for(const [i,page] of pages.entries()){
  inspectedPage=page
  await switchEquipment(page,'Digit'+(i+2),expectedGear[i]!)
  await page.keyboard.press('Escape')
 }
 for(const [i,page] of pages.entries()){
  await expect(gearStatus(page)).toHaveAttribute('data-active',expectedGear[i]!)
  await expect(gearStatus(page)).toHaveAttribute('data-ammo',['24','30','5','8'][i]!)
 }
 }catch(error){
  await attachOnFailure(inspectedPage,testInfo)
  throw error
 }finally{await Promise.all(contexts.map(c=>c.close()))}
})

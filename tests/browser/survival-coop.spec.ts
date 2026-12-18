import { expect,test } from '@playwright/test'

test('real co-op survival applies server damage to own gear and public teammate status',async({browser,baseURL})=>{
 test.setTimeout(150000)
 const contexts=await Promise.all([browser.newContext({baseURL,viewport:{width:640,height:480}}),browser.newContext({baseURL,viewport:{width:640,height:480}})])
 try{
  const [host,guest]=await Promise.all(contexts.map(c=>c.newPage()))
  const ws=[false,false]
  ;[host,guest].forEach((page,i)=>page.on('websocket',s=>{if(s.url().includes('transport=websocket'))ws[i]=true}))
  await Promise.all([host.goto('/?legacy=1'),guest.goto('/?legacy=1')])
  await host.getByLabel('Nickname').fill('Host')
  await host.getByRole('button',{name:'Create room'}).click()
  await expect(host.locator('#room-title')).toHaveText(/Room [A-F0-9]{10}/)
  await guest.getByLabel('Nickname').fill('Scout')
  await guest.getByLabel('Room code').fill((await host.locator('#room-title').getAttribute('data-code'))!)
  await guest.getByRole('button',{name:'Join room'}).click()
  await expect(host.locator('#room-players')).toContainText('Scout')
  await host.getByRole('combobox',{name:'Mode',exact:true}).selectOption('survival')
  await host.getByRole('combobox',{name:'Difficulty',exact:true}).selectOption('recruit')
  await expect(guest.getByRole('combobox',{name:'Mode',exact:true})).toHaveValue('survival')
  await Promise.all([host.getByRole('button',{name:'Ready',exact:true}).click(),guest.getByRole('button',{name:'Ready',exact:true}).click()])
  await host.getByRole('button',{name:'Start match'}).click()
  await expect(host.locator('#wave-status')).toContainText('WAVE 1',{timeout:35000})
  expect(ws).toEqual([true,true])
  const state=async()=>Promise.all([host,guest].map(p=>p.locator('#gear-status').textContent()))
  await expect.poll(async()=> (await state()).some(s=>Number(s?.match(/ARMOR (\d+)/)?.[1]??25)<25),{timeout:60000}).toBe(true)
  const [a,b]=await state()
  const hostHit=Number(a?.match(/ARMOR (\d+)/)?.[1]??25)<25
  const observer=hostHit?guest:host
  await expect(observer.locator('#team-status')).toContainText(hostHit?'Host':'Scout')
  await expect(observer.locator('#team-status')).toContainText(/ARMOR (?:[01]?\d|2[0-4])\b|Downed|Out/)
 }finally{await Promise.all(contexts.map(c=>c.close()))}
})

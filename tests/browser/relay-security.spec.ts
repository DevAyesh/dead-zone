import { expect,test,type Page } from '@playwright/test'

const guard=(p:Page)=>p.locator('#security-status')
async function walkIntoWarning(page:Page){
 await page.bringToFront()
 await page.keyboard.down('w')
 try{
  await expect(guard(page)).toHaveAttribute('data-phase','warning',{timeout:30000})
  await expect(guard(page)).toHaveAttribute('data-focus','true')
 }finally{await page.keyboard.up('w')}
}

test('solo relay guard loads and warns before the first shot',async({page},info)=>{
 await page.addInitScript(()=>Object.defineProperty(HTMLElement.prototype,'requestPointerLock',{value:undefined,configurable:true}))
 await page.goto('/?legacy=1')
 await page.getByRole('button',{name:'Solo survival'}).click()
 await expect(guard(page)).toHaveAttribute('data-assets','ready',{timeout:45000})
 await walkIntoWarning(page)
 await expect(guard(page)).toHaveAttribute('data-shot','1',{timeout:15000})
 await expect(page.locator('#gear-status')).not.toContainText('ARMOR 25')
 const capture=info.outputPath('training-relay-encounter.png')
 await page.screenshot({path:capture,timeout:12000})
 await info.attach('relay encounter',{path:capture,contentType:'image/png'})
})

test('two actual players receive the same relay guard shot and damage update',async({browser,baseURL})=>{
 test.setTimeout(180000)
 const [hc,gc]=await Promise.all([browser.newContext({baseURL,viewport:{width:640,height:400}}),browser.newContext({baseURL,viewport:{width:640,height:400}})])
 try{
  const [host,guest]=await Promise.all([hc.newPage(),gc.newPage()])
  const sockets=[false,false]
  ;[host,guest].forEach((p,i)=>p.on('websocket',s=>{if(s.url().includes('transport=websocket'))sockets[i]=true}))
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
  await Promise.all([host.getByRole('button',{name:'Ready',exact:true}).click(),guest.getByRole('button',{name:'Ready',exact:true}).click()])
  await host.getByRole('button',{name:'Start match'}).click()
  await guest.getByRole('button',{name:'Enter match'}).click()
  await host.getByRole('button',{name:'Enter match'}).click()
  await expect(guard(host)).toHaveAttribute('data-assets','ready',{timeout:45000})
  await guest.evaluate(()=>{
   const box=document.querySelector('#security-status')!
   const observe=new MutationObserver(()=>{
    if(box.getAttribute('data-phase')==='warning'&&box.getAttribute('data-focus')==='false'){
     document.body.dataset.observedTeamWarning='true';observe.disconnect()
    }
   })
   observe.observe(box,{attributes:true})
  })
  await walkIntoWarning(host)
  await expect(guest.locator('body')).toHaveAttribute('data-observed-team-warning','true')
  await Promise.all([host,guest].map(p=>expect(guard(p)).toHaveAttribute('data-shot','1',{timeout:15000})))
  await expect(host.locator('#gear-status')).not.toContainText('ARMOR 25')
  await expect(guest.locator('#team-status')).toContainText(/Host .* ARMOR (?:[01]?\d|2[0-4])\b/)
  expect(sockets).toEqual([true,true])
 }finally{await Promise.all([hc.close(),gc.close()])}
})

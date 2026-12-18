import express from 'express'
import { createServer } from 'node:http'
import { setupRooms } from './rooms'
const app=express()
app.disable('x-powered-by')
app.get('/health',(_req,res)=>res.json({status:'ok',phase:'m2'}))
const port=Number(process.env.PORT??4100)
if(!Number.isInteger(port)||port<1||port>65535)throw new Error('PORT must be an integer from 1 to 65535')
const server=createServer(app)
const origins=(process.env.ALLOWED_ORIGINS??'http://127.0.0.1:5173,http://localhost:5173,http://127.0.0.1:4173').split(',').map(s=>s.trim()).filter(Boolean)
const rooms=setupRooms(server,origins,Date.now,{defaultMode:'deathmatch',allowLegacy:process.env.DEADZONE_LEGACY_QA==='1'})
server.listen(port,process.env.HOST??'127.0.0.1',()=>console.log('Deadzone listening on '+port))
for(const signal of ['SIGINT','SIGTERM'])process.once(signal,()=>{void rooms.close()})

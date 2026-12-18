import express from 'express'
const app = express()
app.disable('x-powered-by')
app.get('/health', (_req,res)=>res.json({status:'ok',phase:'m1'}))
const port=Number(process.env.PORT ?? 4100)
if(!Number.isInteger(port)||port<1||port>65535) throw new Error('PORT must be an integer from 1 to 65535')
app.listen(port,process.env.HOST ?? '127.0.0.1',()=>console.log('Deadzone health endpoint listening on '+port))

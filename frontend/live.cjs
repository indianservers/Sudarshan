// Disposable, visible version of the two-site integration fixture.
const {firefox}=require('@playwright/test')
const {execFileSync}=require('node:child_process')
const {dirname,join}=require('node:path')
async function run(){
 const root="http://127.0.0.1:8765/"
 async function post(path,body){
 const response=await fetch(root+'api/'+path,{method:'POST',headers:{authorization:'Bearer '+process.env.SUD_KEY,'content-type':'application/json'},body:JSON.stringify(body)})
 if(!response.ok)throw Error('Fixture startup failed: '+response.status)
 return response.json()
 }
 const id=await post('projects',{name:'HTTPS demonstration',environment:'Local',rules:[8878,8879].map(port=>({host:'127.0.0.1',port,scheme:'https',path:'/',state:'Approved'}))})
 const info=await post(id+'/sites/start',{})
 const dir=join(dirname(process.env.SUD_DB),'fixture-profile')
 execFileSync('.venv/Scripts/python.exe',['scripts/profile.py',dir,firefox.executablePath()],{input:info.certificate})
 const ctx=await firefox.launchPersistentContext(dir,{headless:false,ignoreHTTPSErrors:false,viewport:null})
 const closed=new Promise(resolve=>ctx.once('close',resolve))
 const dashboard=ctx.pages()[0]
 await dashboard.goto(root+'#'+process.env.SUD_KEY)
 await dashboard.waitForSelector('.stats')
 for(let port of [8878,8879]){
 const site=await ctx.newPage()
 const response=await site.goto('https://127.0.0.1:'+port)
 console.log(await site.title(),response.status(),(await response.securityDetails()).protocol)
 }
 await closed
}
run().catch(e=>{console.error(e.name);process.exit(1)})

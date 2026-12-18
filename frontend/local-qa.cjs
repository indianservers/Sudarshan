const { chromium } = require("@playwright/test");
const Ajv = require("ajv");
const fs = require("node:fs");
const path = require("node:path");
const esc = value => String(value).replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;");
const axe = fs.readFileSync(require.resolve("axe-core/axe.min.js"), "utf8");

async function run(config, record=false) {
  const {name, origin, pages=[], contracts=[]} = config;
  const base = new URL(origin);
  if (!/^https?:$/.test(base.protocol) || !["localhost","127.0.0.1","[::1]"].includes(base.hostname)
      || base.origin !== origin || !/^[a-z0-9_-]{1,60}$/i.test(name || "") || !pages.length)
    throw Error("Provide a workspace name, a loopback origin without trailing slash and at least one page");
  function local(route) {
    const url = new URL(route, base);
    if (url.origin !== origin || url.username || url.password) throw Error("Expected same-origin route");
    return url.href;
  }
  const dir = path.resolve(__dirname,"test-results","local-qa",name);
  fs.mkdirSync(dir,{recursive:true});
  const file = path.resolve(__dirname,".qa-baselines",name+".json");
  if(record) fs.mkdirSync(path.dirname(file),{recursive:true});
  const previous = !record && fs.existsSync(file) ? JSON.parse(fs.readFileSync(file)) : null;
  const checks=[], traffic=[], metrics={};
  function check(label,ok,detail="") { checks.push({label,ok:!!ok,detail}); }
  const browser = await chromium.launch({channel:"chrome"});
  try {
    for (const [index,test] of pages.entries()) {
      const ctx = await browser.newContext({serviceWorkers:"block", viewport:test.viewport});
      const label = test.name || "Page "+(index+1);
      try {
        const blocked = new WeakSet();
        await ctx.route("**/*",route => {
          if(new URL(route.request().url()).origin === origin) return route.continue();
          blocked.add(route.request());
          return route.abort();
        });
        await ctx.routeWebSocket("**/*",ws => ws.close());
        const page = await ctx.newPage();
        page.setDefaultTimeout(6000);
        page.on("pageerror",()=>check(label+" script error",false,"Inspect the browser console."));
        page.on("requestfailed",r=>check(label+" "+r.resourceType()+" request failed",false,blocked.has(r) ? "Blocked by same-origin QA policy" : r.failure()?.errorText || "Network failure"));
        page.on("response",r=>{
          const req=r.request();
          traffic.push([label,req.method(),req.resourceType(),r.status(),Math.round(performance.now()-start)]);
          if(r.status()>=400) check(label+" HTTP "+r.status(),false,"Review the failed "+req.resourceType()+" response.");
        });
        const start=performance.now();
        await page.goto(local(test.path));
        const ms=Math.round(await page.evaluate(()=>performance.getEntriesByType("navigation")[0].duration));
        const key=JSON.stringify([origin,label,test.path,test.viewport]);
        metrics[key]=ms;
        const old=previous?.[key];
        const limit=Math.min(test.maxLoadMs ?? 3000,old == null ? Infinity : old*1.25+100);
        check(label+" load",ms<=limit,ms+" ms / budget "+Math.round(limit)+" ms"+(old==null?"":" / baseline "+old+" ms"));
        for(const step of test.steps || []) {
          const el=page.locator(step.selector);
          if(step.action==="click") await el.click();
          else if(step.action==="fill") await el.fill(step.value);
          else if(step.action==="visible") await el.waitFor({state:"visible"});
          else if(step.action==="text" && typeof step.value==="string")
            await require("@playwright/test").expect(el).toContainText(step.value);
          else throw Error("Unknown step");
          check(label+" "+step.action+" "+step.selector,true);
        }
        await page.evaluate(axe);
        const violations=await page.evaluate(async()=> (await window.axe.run(document,{
          runOnly:{type:"tag",values:["wcag2a","wcag2aa","wcag21aa"]},resultTypes:["violations"]
        })).violations.map(v=>[v.id,v.help,v.nodes.length,v.nodes[0].target.join(" ")]));
        if(!violations.length) check(label+" automated accessibility",true);
        for(const [id,help,count,target] of violations)
          check(label+" "+id,false,help+" ("+count+"). First match "+target);
      } catch(e) { check(label,false,e.name+" during page load, interaction or accessibility scan. Check the configured steps and local server."); }
      finally { await ctx.close(); }
    }
    for(const spec of contracts) {
      const label=spec.name || "API";
      try {
        const validate=spec.statusOnly === true ? null : new Ajv({allErrors:true}).compile(spec.schema);
        const start=performance.now();
        const response=await fetch(local(spec.path),{redirect:"manual",signal:AbortSignal.timeout(6000)});
        traffic.push([label,"GET","API",response.status,Math.round(performance.now()-start)]);
        check(label+" status",response.status===(spec.status??200),"Received "+response.status);
        if (!validate) continue;
        const valid=validate(await response.json());
        check(label+" JSON schema",valid,(validate.errors||[]).map(e=>e.instancePath+" "+e.message).join(", "));
      } catch {check(label,false,"Check the schema, local endpoint and JSON response.");}
    }
  } finally {await browser.close();}
  const failed=checks.filter(c=>!c.ok).length;
  if(record && !failed) fs.writeFileSync(file,JSON.stringify(metrics,null,2));
  const max=Math.max(1,...traffic.map(t=>t[4]));
  const html=`<!doctype html><html lang="en"><meta charset="utf-8"><title>Local QA</title>
  <style>body{font:16px/1.6 system-ui;margin:5% auto;width:90%;max-width:1050px;color:#173149;background:#f4f8fb}table{width:100%;background:white;border-collapse:collapse}td,th{padding:10px;text-align:left;border-bottom:1px solid #dae3ec;overflow-wrap:anywhere}b{color:#00654c}.fail{color:#b12526}i{display:inline-block;background:#208778;height:9px}small{letter-spacing:2px}</style>
  <small>SECUREIT / LOCAL QA</small><h1>${esc(name)} · ${failed} failed of ${checks.length}</h1>
  ${esc(origin)} · ${new Date().toISOString()}
  <h2>Checks and guidance</h2><table><tr><th>Result<th>Check<th>Details</tr>
  ${checks.map(c=>`<tr><td><b class="${c.ok?"":"fail"}">${c.ok?"Pass":"Fail"}</b><td>${esc(c.label)}<td>${esc(c.detail)}</tr>`).join("")}</table>
  <h2>HTTP responses</h2>Time to response headers from each scenario’s start, in milliseconds.
  <table><tr><th>Scenario<th>Method<th>Type<th>Status<th>Elapsed<th>Relative time</tr>
  ${traffic.map(t=>"<tr>"+t.map(x=>"<td>"+esc(x)).join("")+'<td style="width:30%"><i style="width:'+100*t[4]/max+'%"></i></tr>').join("")}</table></html>`;
  fs.writeFileSync(path.join(dir,"index.html"),html);
  fs.writeFileSync(path.join(dir,"result.json"),JSON.stringify({checks,traffic,metrics},null,2));
  console.log(path.join(dir,"index.html"),failed,"failed");
  return failed;
}
module.exports=run;
if(require.main===module) run(JSON.parse(fs.readFileSync(process.argv[2],"utf8")),process.argv.includes("--record")).then(n=>process.exitCode=n?1:0);
